//! What the mix thread mixes: the master card's blocks as they come, and beside them the extra cards' inputs, brought
//! to the master's clock (`audio_io::ClockedReader`). With no extra card the master's blocks go through as they are.

use super::super::graph::Graph;
use super::super::layout::Layout;
use super::mix_thread::BLOCK;
use audio_io::{ClockedReader, PulseReader};
use std::collections::VecDeque;

/// Blocks kept for a graph to start on: the longest latency an insert has, and more.
const PAST: usize = 12;
/// Blocks a new graph hears besides those its latency takes, so its filters have settled.
const SETTLE: usize = 2;

pub struct Inputs {
    pub layout: Layout,
    /// The master card's clock; none while there is no extra card.
    pub clock: Option<PulseReader>,
    /// The extra cards that are open, by key.
    feeds: Vec<(u64, Box<ClockedReader>)>,
    /// The last blocks mixed, the newest last.
    past: VecDeque<Vec<f32>>,
}

impl Inputs {
    pub fn new(layout: Layout) -> Self {
        Self {
            layout,
            clock: None,
            feeds: Vec::new(),
            past: VecDeque::with_capacity(PAST + 1),
        }
    }

    /// The next block to mix, `layout.stride()` wide: the master's `block`, whose first frame is `first` on its
    /// stream, and what the extra cards gave meanwhile.
    pub fn next(&mut self, block: &[f32], first: u64) -> &[f32] {
        let mut frames = if self.past.len() < PAST {
            Vec::new()
        } else {
            self.past.pop_front().unwrap_or_default()
        };
        frames.clear();
        let (master, stride) = (self.layout.master, self.layout.stride());
        if stride == master {
            frames.extend_from_slice(block);
        } else {
            frames.resize(BLOCK * stride, 0.0);
            let rows = frames.chunks_exact_mut(stride);
            for (to, from) in rows.zip(block.chunks_exact(master)) {
                to[..master].copy_from_slice(from);
            }
        }
        if let Some(clock) = self.clock.as_mut() {
            let line = clock.read();
            for (key, reader) in &mut self.feeds {
                let card = self.layout.card(*key);
                // One the graph doesn't take yet is read all the same: it is ready when a new graph does.
                let inputs = card.map_or(&[][..], |card| &card.inputs);
                let sound = reader.read(line, first, BLOCK, inputs);
                let Some(card) = card.filter(|card| !card.inputs.is_empty()) else {
                    continue;
                };
                let rows = frames.chunks_exact_mut(stride);
                for (to, from) in rows.zip(sound.chunks_exact(inputs.len())) {
                    to[card.base..card.base + inputs.len()].copy_from_slice(from);
                }
            }
        }
        self.past.push_back(frames);
        self.past.back().expect("just pushed")
    }

    /// A card gives sound (again), or is let go; the reader before comes back, to be freed elsewhere.
    pub fn set_feed(
        &mut self,
        key: u64,
        reader: Option<Box<ClockedReader>>,
    ) -> Option<Box<ClockedReader>> {
        let at = self.feeds.iter().position(|(k, _)| *k == key);
        let old = at.map(|at| self.feeds.swap_remove(at).1);
        if let Some(reader) = reader {
            self.feeds.push((key, reader));
        }
        old
    }

    /// Goes over to `layout` with `graph`, which first hears the last blocks: its delays and lookaheads are full when
    /// it takes over, so no channel drops out while they fill.
    pub fn change(&mut self, layout: Layout, graph: &mut Graph) {
        let columns = layout.columns_in(&self.layout);
        let from = self.layout.stride();
        for block in &mut self.past {
            *block = block
                .chunks_exact(from)
                .flat_map(|frame| columns.iter().map(|c| c.map_or(0.0, |c| frame[c])))
                .collect();
        }
        let heard = graph.latency().div_ceil(BLOCK) + SETTLE;
        for block in self.past.iter().skip(self.past.len().saturating_sub(heard)) {
            graph.process(block, layout.stride(), BLOCK);
        }
        self.layout = layout;
    }
}
