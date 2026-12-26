//! Keeps the feed on this computer's clock. The card's clock runs a little fast or slow against it (tens of parts per
//! million, so a tenth of a second in a long stream), and OBS plays on the computer's. How many frames the feed has
//! made is held to the time that has passed, by making the sound a few millionths longer or shorter.

use super::FEED_RATE;
use std::time::{Duration, Instant};

/// Blocks (10 ms each) between two looks. The earliest block of a look counts: one can come late, never early.
const LOOK_BLOCKS: usize = 20;
/// How hard an error is pulled back, per second, and how fast the card's own rate is learned.
const PULL: f64 = 0.05;
const LEARN: f64 = PULL * PULL / 4.0;
/// No card is this far off: the most the sound is stretched.
const MAX_ADJUST: f64 = 1e-3;
/// Further off than this, sound was lost or came twice: the line is made whole at once.
const JUMP_S: f64 = 0.03;

pub struct ClockLock {
    /// When frame 0 reached the feed, on the line the earliest blocks draw.
    start: Option<Instant>,
    settled: bool,
    earliest: f64,
    blocks: usize,
    learned: f64,
    adjust: f64,
}

impl ClockLock {
    pub fn new() -> Self {
        Self {
            start: None,
            settled: false,
            earliest: f64::INFINITY,
            blocks: 0,
            learned: 0.0,
            adjust: 0.0,
        }
    }

    /// Once `made` frames exist after a block that came at `now`: how many frames of silence to add (or, negative, to
    /// leave out) to be back on the line; nearly always none.
    pub fn block(&mut self, now: Instant, made: u64) -> i64 {
        let made_s = made as f64 / FEED_RATE;
        let start = *self
            .start
            .get_or_insert_with(|| now - Duration::from_secs_f64(made_s));
        let behind = now.duration_since(start).as_secs_f64() - made_s;
        self.earliest = self.earliest.min(behind);
        self.blocks += 1;
        if self.blocks < LOOK_BLOCKS {
            return 0;
        }
        let error = self.earliest;
        let seconds = self.blocks as f64 * 0.01;
        (self.earliest, self.blocks) = (f64::INFINITY, 0);
        if !self.settled {
            // The first block may have been a late one: the line starts at the earliest.
            self.settled = true;
            self.start = Some(shift(start, error));
            return 0;
        }
        if error.abs() > JUMP_S {
            return (error * FEED_RATE).round() as i64;
        }
        self.learned = (self.learned + error * LEARN * seconds).clamp(-MAX_ADJUST, MAX_ADJUST);
        self.adjust = (self.learned + error * PULL).clamp(-MAX_ADJUST, MAX_ADJUST);
        0
    }

    /// Feed frames to make for each frame the card should give in the same time: 1 is the card's rate as it says.
    pub fn stretch(&self) -> f64 {
        1.0 + self.adjust
    }

    /// How fast the card's clock runs against this computer's, in parts per million.
    pub fn card_ppm(&self) -> f64 {
        -self.learned * 1e6
    }

    /// The frame that reached (or will reach) the feed at `at`; none before the first block.
    pub fn frame_at(&self, at: Instant) -> Option<u64> {
        let start = self.start?;
        Some((at.saturating_duration_since(start).as_secs_f64() * FEED_RATE) as u64)
    }
}

fn shift(at: Instant, by_s: f64) -> Instant {
    if by_s < 0.0 {
        at - Duration::from_secs_f64(-by_s)
    } else {
        at + Duration::from_secs_f64(by_s)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A card `ppm` off, its blocks up to 6 ms late: the feed's frames against the time passed, in ms, at the end.
    fn run(ppm: f64, minutes: u64, lost_at_s: Option<u64>) -> (f64, ClockLock) {
        let mut lock = ClockLock::new();
        let start = Instant::now();
        let (mut made, mut late, mut lost) = (0.0f64, 0u64, 0.0);
        let mut now = start;
        for block in 1..=minutes * 6_000 {
            if lost_at_s.is_some_and(|s| s * 100 == block) {
                lost = 0.25;
            }
            late = (late * 31 + 7) % 61;
            let at = block as f64 * 0.01 / (1.0 + ppm / 1e6) + lost + late as f64 * 1e-4;
            now = start + Duration::from_secs_f64(at);
            made += 480.0 * lock.stretch();
            made += lock.block(now, made as u64) as f64;
        }
        let line = lock.frame_at(now).unwrap() as f64;
        ((line - made) / 48.0, lock)
    }

    #[test]
    fn a_fast_or_slow_card_stays_on_the_computers_clock_for_two_hours() {
        for ppm in [-200.0, -30.0, 0.0, 30.0, 200.0] {
            let (behind_ms, lock) = run(ppm, 120, None);
            assert!(
                (-1.0..7.0).contains(&behind_ms),
                "{ppm} ppm: {behind_ms} ms"
            );
            assert!(
                (lock.card_ppm() - ppm).abs() < 5.0,
                "{ppm} ppm: read as {}",
                lock.card_ppm()
            );
        }
    }

    #[test]
    fn sound_lost_on_the_way_is_made_up_with_silence() {
        let (behind_ms, _) = run(20.0, 5, Some(120));
        assert!((-1.0..7.0).contains(&behind_ms), "{behind_ms} ms");
    }
}
