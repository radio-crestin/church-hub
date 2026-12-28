//! Where each card's inputs lie in the frames the mix thread works on: the master card's all, first, then of each
//! extra card those some channel takes.

use super::config::{BroadcastConfig, ChannelConfig};

/// An extra card's part of a frame.
#[derive(Debug, Clone, PartialEq)]
pub struct CardColumns {
    /// Which of the open cards (`cards::Cards`).
    pub key: u64,
    /// Its inputs (0-based), side by side from column `base` on.
    pub inputs: Vec<usize>,
    pub base: usize,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Layout {
    /// The master card's inputs.
    pub master: usize,
    /// The extra cards in the setup's order; none for one that isn't there.
    pub extra: Vec<Option<CardColumns>>,
}

impl Layout {
    /// One card and no more: live without extra cards, and a recording's tracks.
    pub fn one_card(inputs: usize) -> Self {
        Self {
            master: inputs,
            extra: Vec::new(),
        }
    }

    /// `keys`: the extra cards, `ChannelConfig.card` 1 first.
    pub fn new(config: &BroadcastConfig, master: usize, keys: &[Option<u64>]) -> Self {
        let mut base = master;
        let extra = keys
            .iter()
            .enumerate()
            .map(|(k, key)| {
                let on_it = |c: &&ChannelConfig| usize::from(c.card) == k + 1;
                let mut inputs: Vec<usize> = config
                    .channels
                    .iter()
                    .filter(on_it)
                    .map(|c| usize::from(c.source) - 1)
                    .collect();
                inputs.sort_unstable();
                inputs.dedup();
                key.map(|key| {
                    let columns = CardColumns { key, inputs, base };
                    base += columns.inputs.len();
                    columns
                })
            })
            .collect();
        Self { master, extra }
    }

    pub fn cards(&self) -> impl Iterator<Item = &CardColumns> {
        self.extra.iter().flatten()
    }

    pub fn card(&self, key: u64) -> Option<&CardColumns> {
        self.cards().find(|card| card.key == key)
    }

    /// The extra cards' keys, as `new` takes them.
    pub fn keys(&self) -> Vec<Option<u64>> {
        self.extra
            .iter()
            .map(|card| card.as_ref().map(|card| card.key))
            .collect()
    }

    /// Columns in a frame.
    pub fn stride(&self) -> usize {
        self.master + self.cards().map(|card| card.inputs.len()).sum::<usize>()
    }

    /// The column of card `card`'s input `source` (1-based); none where nothing can be heard.
    pub fn column(&self, card: u8, source: u16) -> Option<usize> {
        let input = usize::from(source).checked_sub(1)?;
        if card == 0 {
            return (input < self.master).then_some(input);
        }
        let columns = self.extra.get(usize::from(card) - 1)?.as_ref()?;
        let at = columns.inputs.iter().position(|i| *i == input)?;
        Some(columns.base + at)
    }

    /// For each of this layout's columns, the one `other` has for the same input of the same card.
    pub fn columns_in<'a>(&'a self, other: &'a Layout) -> impl Iterator<Item = Option<usize>> + 'a {
        let master = (0..self.master).map(|c| (c < other.master).then_some(c));
        let extra = self.cards().flat_map(|card| {
            let there = other.card(card.key);
            card.inputs.iter().map(move |input| {
                let there = there?;
                Some(there.base + there.inputs.iter().position(|i| i == input)?)
            })
        });
        master.chain(extra)
    }
}
