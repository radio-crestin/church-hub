//! Whether a setup's channels and cards go together.

use super::super::args::CardArgs;
use super::super::config::{BroadcastConfig, MAX_CARDS};
use super::super::layout::Layout;
use super::card::Card;

/// Refuses the same card twice, too many of them, and a channel on a card beyond them. `master`: the card the mix runs
/// on, when known; `cards`: the extra ones.
pub fn check(
    config: &BroadcastConfig,
    master: Option<&str>,
    cards: &[CardArgs],
) -> Result<(), String> {
    if cards.len() >= MAX_CARDS {
        return Err(format!(
            "A mix takes at most {MAX_CARDS} sound cards: its own and {} more",
            MAX_CARDS - 1
        ));
    }
    let devices: Vec<&str> = master
        .into_iter()
        .chain(cards.iter().filter_map(|c| c.device_id.as_deref()))
        .collect();
    for (i, device) in devices.iter().enumerate() {
        if devices[..i].contains(device) {
            return Err(format!("The card {device} is in the mix twice"));
        }
    }
    within(config, cards.len())
}

/// Refuses a channel on a card past the `extra` ones there are.
pub fn within(config: &BroadcastConfig, extra: usize) -> Result<(), String> {
    match config.channels.iter().find(|c| usize::from(c.card) > extra) {
        None => Ok(()),
        Some(c) => Err(format!(
            "Channel \"{}\" is on card {}, and the mix has {}",
            c.name,
            c.card,
            match extra {
                0 => "only its own, card 0".into(),
                _ => format!("cards 0 to {extra}"),
            }
        )),
    }
}

/// The first channel that asks a card for an input it hasn't, in words.
pub fn beyond(config: &BroadcastConfig, layout: &Layout, card: &Card) -> Option<String> {
    let on = layout.keys().iter().position(|k| *k == Some(card.key))? + 1;
    let channel = config
        .channels
        .iter()
        .find(|c| usize::from(c.card) == on && usize::from(c.source) > card.inputs)?;
    Some(format!(
        "\"{}\" takes its input {}, and it has only {}",
        channel.name, channel.source, card.inputs
    ))
}
