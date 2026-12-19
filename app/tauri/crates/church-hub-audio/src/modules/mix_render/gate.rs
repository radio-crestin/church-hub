//! A console channel's gate, for the simulated after: it opens when the level (an instant-attack follower releasing
//! over DETECT_RELEASE_S, so a low note's zero crossings don't count as silence) goes over the threshold, stays open
//! `hold` after it falls back, and closes to `range` dB down; its gain moves at the attack time opening and the
//! release time closing.

use church_hub_hostfx::dsp::{coefficient, db, Follower};

const DETECT_RELEASE_S: f32 = 0.02;

pub struct Gate {
    detector: Follower,
    threshold: f32,
    floor: f32,
    hold: u32,
    held: u32,
    opening: f32,
    closing: f32,
    gain: f32,
}

impl Gate {
    pub fn new(
        threshold_db: f32,
        range_db: f32,
        attack_ms: f32,
        hold_ms: f32,
        release_ms: f32,
        rate: f32,
    ) -> Self {
        let mut detector = Follower::default();
        detector.set(0.0, DETECT_RELEASE_S, rate);
        Self {
            detector,
            threshold: db(threshold_db),
            floor: db(-range_db),
            hold: (hold_ms * 0.001 * rate).round() as u32,
            held: 0,
            opening: coefficient(attack_ms * 0.001, rate),
            closing: coefficient(release_ms * 0.001, rate),
            // closed until the first sound, as a gate is on silence
            gain: db(-range_db),
        }
    }

    #[inline]
    pub fn process(&mut self, x: f32) -> f32 {
        if self.detector.process(x.abs()) >= self.threshold {
            self.held = self.hold.max(1);
        } else {
            self.held = self.held.saturating_sub(1);
        }
        let target = if self.held > 0 { 1.0 } else { self.floor };
        let c = if target > self.gain {
            self.opening
        } else {
            self.closing
        };
        self.gain = target + (self.gain - target) * c;
        x * self.gain
    }
}
