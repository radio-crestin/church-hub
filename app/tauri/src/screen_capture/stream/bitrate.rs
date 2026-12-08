//! The stream's bitrate: a target from the picture size and rate, cut when
//! a viewer can't keep up, raised back slowly once things are calm.

use std::time::{Duration, Instant};

const MIN_BITRATE: u32 = 1_000_000;
const MAX_BITRATE: u32 = 25_000_000;
/// Bits per pixel per frame for screen content (text, slides, video).
const BITS_PER_PIXEL: f64 = 0.1;
const CALM_BEFORE_RAISE: Duration = Duration::from_secs(2);

pub fn target_bitrate(width: u32, height: u32, fps: u32) -> u32 {
    let bits = width as f64 * height as f64 * fps as f64 * BITS_PER_PIXEL;
    (bits as u32).clamp(MIN_BITRATE, MAX_BITRATE)
}

pub struct Bitrate {
    current: u32,
    target: u32,
    calm_since: Instant,
}

impl Bitrate {
    pub fn new(target: u32) -> Bitrate {
        Bitrate {
            current: target,
            target,
            calm_since: Instant::now(),
        }
    }

    pub fn current(&self) -> u32 {
        self.current
    }

    /// A new picture size: aims for its target, keeping a cut in force.
    pub fn retarget(&mut self, target: u32) {
        let cut = self.current as f64 / self.target.max(1) as f64;
        self.target = target;
        self.current = ((target as f64 * cut.min(1.0)) as u32).max(MIN_BITRATE);
    }

    /// A viewer dropped frames: a quarter less, at once.
    pub fn congested(&mut self) -> u32 {
        self.current = (self.current / 4 * 3).max(MIN_BITRATE);
        self.calm_since = Instant::now();
        self.current
    }

    /// The new bitrate when it is time to raise it back.
    pub fn tick(&mut self) -> Option<u32> {
        if self.current >= self.target || self.calm_since.elapsed() < CALM_BEFORE_RAISE {
            return None;
        }
        self.current = (self.current / 10 * 11).min(self.target);
        self.calm_since = Instant::now();
        Some(self.current)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_target_follows_size_and_rate_within_bounds() {
        assert_eq!(target_bitrate(1920, 1080, 30), 6_220_800);
        assert_eq!(target_bitrate(320, 180, 10), MIN_BITRATE);
        assert_eq!(target_bitrate(3840, 2160, 60), MAX_BITRATE);
    }

    #[test]
    fn congestion_cuts_and_calm_raises_back_to_the_target() {
        let mut bitrate = Bitrate::new(8_000_000);
        assert_eq!(bitrate.congested(), 6_000_000);
        assert_eq!(bitrate.tick(), None, "not calm long enough");
        bitrate.calm_since -= CALM_BEFORE_RAISE;
        assert_eq!(bitrate.tick(), Some(6_600_000));
        bitrate.retarget(4_000_000);
        assert_eq!(bitrate.current(), 3_300_000, "the cut carries over");
    }
}
