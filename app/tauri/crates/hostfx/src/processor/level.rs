//! Small audio-thread helpers: a gain ramp for fades and crossfades, peaks, a lock-free running maximum, and the
//! guard that keeps NaN and infinity off the console.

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

/// What a meter reads for a NaN or infinite sample: the most it can, so a broken signal shows as over, never as
/// silence (`f32::max` would skip a NaN) or as a value JSON can't carry.
pub const NON_FINITE_PEAK: f32 = f32::MAX;

#[inline]
pub fn peak(samples: &[f32]) -> f32 {
    samples.iter().fold(0.0f32, |m, s| m.max(if s.is_finite() { s.abs() } else { NON_FINITE_PEAK }))
}

/// Replaces NaN and infinite samples with silence; true when there were any.
#[inline]
pub fn sanitize(samples: &mut [f32]) -> bool {
    if samples.iter().all(|s| s.is_finite()) {
        return false;
    }
    for s in samples.iter_mut().filter(|s| !s.is_finite()) {
        *s = 0.0;
    }
    true
}

#[inline]
pub fn store_max(cell: &AtomicU32, value: f32) {
    if value > f32::from_bits(cell.load(Ordering::Relaxed)) {
        cell.store(value.to_bits(), Ordering::Relaxed);
    }
}
