//! Counts what a card gives against the time that passes, on its own audio thread.

use audio_io::{Block, Node};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Instant;

/// How much sound one look goes over. A block can come late, never early, so the earliest one of a look counts.
const LOOK_S: f64 = 5.0;

/// How far the card has run ahead by the last look, in ms (NaN before the first one).
#[derive(Clone)]
pub struct Ahead(Arc<AtomicU64>);

impl Ahead {
    fn new() -> Self {
        Self(Arc::new(AtomicU64::new(f64::NAN.to_bits())))
    }

    pub fn ms(&self) -> Option<f64> {
        Some(f64::from_bits(self.0.load(Ordering::Relaxed))).filter(|ms| !ms.is_nan())
    }
}

pub struct ClockNode {
    ahead: Ahead,
    start: Option<Instant>,
    /// The card's sound so far, and where this look began, in seconds of it.
    card_s: f64,
    look_from_s: f64,
    earliest: f64,
}

impl ClockNode {
    pub fn new() -> (Self, Ahead) {
        let ahead = Ahead::new();
        let node = Self {
            ahead: ahead.clone(),
            start: None,
            card_s: 0.0,
            look_from_s: 0.0,
            earliest: f64::NEG_INFINITY,
        };
        (node, ahead)
    }

    /// `block_s` seconds of the card's sound came at `now`.
    fn count(&mut self, now: Instant, block_s: f64) {
        let start = *self.start.get_or_insert(now);
        self.card_s += block_s;
        let ahead_s = self.card_s - now.duration_since(start).as_secs_f64();
        self.earliest = self.earliest.max(ahead_s);
        if self.card_s - self.look_from_s < LOOK_S {
            return;
        }
        let ms = self.earliest * 1_000.0;
        self.ahead.0.store(ms.to_bits(), Ordering::Relaxed);
        self.look_from_s = self.card_s;
        self.earliest = f64::NEG_INFINITY;
    }
}

impl Node for ClockNode {
    fn process(&mut self, block: &mut Block) {
        self.count(
            Instant::now(),
            block.frames as f64 / f64::from(block.sample_rate),
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[test]
    fn a_fast_or_slow_card_is_as_far_ahead_as_its_clock_makes_it_in_two_hours() {
        for ppm in [-200.0, -45.0, 0.0, 60.0] {
            let (mut node, ahead) = ClockNode::new();
            let (start, block_s) = (Instant::now(), 0.02);
            let mut first = None;
            for block in 1..=360_000u64 {
                // Each block comes up to 15 ms late.
                let late = (block * 7 % 16) as f64 / 1_000.0;
                let at = block as f64 * block_s / (1.0 + ppm / 1e6) + late;
                node.count(start + Duration::from_secs_f64(at), block_s);
                first = first.or(ahead.ms());
            }
            let ran = ahead.ms().unwrap() - first.unwrap();
            let wanted = (7_200.0 - LOOK_S) * ppm / 1_000.0;
            assert!(
                (ran - wanted).abs() < 1.0,
                "{ppm} ppm: {ran} ms, not {wanted}"
            );
        }
    }
}
