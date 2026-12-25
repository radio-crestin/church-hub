//! Counts what a card gives against the time that passes, on its own audio thread.

use audio_io::{Block, Node};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Instant;

/// How much sound one look goes over. A block can come late, never early, so the earliest one of a look counts.
const LOOK_S: f64 = 5.0;
/// More than any card's clock runs off in one look, uneven blocks included: beyond it, sound was lost on the way here,
/// and that is no drift of the card's clock.
const LOST_MS: f64 = 4.0;

/// What the node says of its card.
#[derive(Clone)]
pub struct Clock {
    /// How far the card has run ahead by the last look, in ms (NaN before the first one).
    ahead: Arc<AtomicU64>,
    /// The latest a block came since it was last asked, in microseconds.
    late: Arc<AtomicU64>,
}

impl Clock {
    fn new() -> Self {
        Self {
            ahead: Arc::new(AtomicU64::new(f64::NAN.to_bits())),
            late: Arc::default(),
        }
    }

    pub fn ahead_ms(&self) -> Option<f64> {
        Some(f64::from_bits(self.ahead.load(Ordering::Relaxed))).filter(|ms| !ms.is_nan())
    }

    /// How late the card's sound came at worst since the last call, in ms: a computer that stalls.
    pub fn take_late_ms(&self) -> f64 {
        self.late.swap(0, Ordering::Relaxed) as f64 / 1_000.0
    }
}

pub struct ClockNode {
    clock: Clock,
    start: Option<Instant>,
    /// The card's sound so far, and where this look began, in seconds of it.
    card_s: f64,
    look_from_s: f64,
    earliest: f64,
}

impl ClockNode {
    pub fn new() -> (Self, Clock) {
        let clock = Clock::new();
        let node = Self {
            clock: clock.clone(),
            start: None,
            card_s: 0.0,
            look_from_s: 0.0,
            earliest: f64::NEG_INFINITY,
        };
        (node, clock)
    }

    /// `block_s` seconds of the card's sound came at `now`.
    fn count(&mut self, now: Instant, block_s: f64) {
        let start = *self.start.get_or_insert(now);
        self.card_s += block_s;
        let ahead_s = self.card_s - now.duration_since(start).as_secs_f64();
        self.earliest = self.earliest.max(ahead_s);
        let before = self.clock.ahead_ms();
        if let Some(before) = before {
            let late_us = (before - ahead_s * 1_000.0) * 1_000.0;
            self.clock.late.fetch_max(late_us as u64, Ordering::Relaxed);
        }
        if self.card_s - self.look_from_s < LOOK_S {
            return;
        }
        let mut ms = self.earliest * 1_000.0;
        if let Some(before) = before.filter(|b| (ms - b).abs() > LOST_MS) {
            self.card_s += (before - ms) / 1_000.0;
            ms = before;
        }
        self.clock.ahead.store(ms.to_bits(), Ordering::Relaxed);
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

    /// How far a card `ppm` off ran ahead in two hours, less what its clock made of it, in ms; `lost_s` of its sound
    /// is lost on the way at the half.
    fn off_after_two_hours(ppm: f64, lost_s: f64) -> f64 {
        let (mut node, clock) = ClockNode::new();
        let (start, block_s) = (Instant::now(), 0.02);
        let mut first = None;
        for block in 1..=360_000u64 {
            // Each block comes up to 15 ms late.
            let late = (block * 7 % 16) as f64 / 1_000.0;
            let lost = if block > 180_000 { lost_s } else { 0.0 };
            let at = block as f64 * block_s / (1.0 + ppm / 1e6) + late + lost;
            node.count(start + Duration::from_secs_f64(at), block_s);
            first = first.or(clock.ahead_ms());
        }
        let wanted = (7_200.0 - LOOK_S) * ppm / 1_000.0;
        clock.ahead_ms().unwrap() - first.unwrap() - wanted
    }

    #[test]
    fn a_fast_or_slow_card_is_as_far_ahead_as_its_clock_makes_it_in_two_hours() {
        for ppm in [-200.0, -45.0, 0.0, 60.0] {
            let off = off_after_two_hours(ppm, 0.0);
            assert!(off.abs() < 1.0, "{ppm} ppm: {off} ms off");
        }
    }

    #[test]
    fn sound_lost_on_the_way_is_no_drift_of_the_cards_clock() {
        for ppm in [-200.0, 0.0, 60.0] {
            let off = off_after_two_hours(ppm, 0.03);
            assert!(off.abs() < 2.0, "{ppm} ppm: {off} ms off");
        }
    }

    #[test]
    fn a_computer_that_stalls_shows_as_sound_that_comes_late_once() {
        let (mut node, clock) = ClockNode::new();
        let start = Instant::now();
        let mut late = Vec::new();
        for block in 1..=1_500u64 {
            // The sound of 80 ms is held up, then comes all at once.
            let due = block as f64 * 0.02;
            let at = if (1_001..=1_004).contains(&block) {
                due.max(1_004.0 * 0.02 + 0.02)
            } else {
                due
            };
            node.count(start + Duration::from_secs_f64(at), 0.02);
            if block % 500 == 0 {
                late.push(clock.take_late_ms());
            }
        }
        assert!(late[0] < 1.0 && late[1] < 1.0, "{late:?}");
        assert!((late[2] - 80.0).abs() < 1.0, "{late:?}");
        assert!(clock.take_late_ms() < 1.0);
    }
}
