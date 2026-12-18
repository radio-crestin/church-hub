//! Small audio-thread helpers: a gain ramp for fades and crossfades, peaks, and a lock-free running maximum.

use std::sync::atomic::{AtomicU32, Ordering};

pub const FADE_SECONDS: f32 = 0.005;

/// A gain that moves linearly towards its target, one fade length (5 ms) from 0 to 1.
pub struct Ramp {
    pub value: f32,
    step: f32,
}

impl Ramp {
    pub fn new(value: f32, sample_rate: f32) -> Self {
        Self { value, step: 1.0 / (FADE_SECONDS * sample_rate).max(1.0) }
    }

    /// The value at the start and the end of a block of `frames`.
    pub fn advance(&mut self, target: f32, frames: usize) -> (f32, f32) {
        let start = self.value;
        let delta = self.step * frames as f32;
        self.value = if (target - start).abs() <= delta { target } else { start + delta.copysign(target - start) };
        (start, self.value)
    }
}

#[inline]
pub fn peak(samples: &[f32]) -> f32 {
    samples.iter().fold(0.0f32, |m, s| m.max(s.abs()))
}

#[inline]
pub fn store_max(cell: &AtomicU32, value: f32) {
    if value > f32::from_bits(cell.load(Ordering::Relaxed)) {
        cell.store(value.to_bits(), Ordering::Relaxed);
    }
}
