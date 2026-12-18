//! Building blocks the host effects share (`crate::fx`): delay lines, filters, envelopes,
//! oversampling, mixing matrices and modulation. Each allocates in `new`/`prepare` only; the
//! per-sample methods are audio-thread safe.

pub mod delay;
pub mod envelope;
pub mod filter;
pub mod mix;
pub mod oversample;
pub mod random;

pub use delay::DelayLine;
pub use envelope::{coefficient, Follower};
pub use filter::{DcBlocker, OnePole, Svf, SvfMode};

/// Decibels to a linear gain.
#[inline]
pub fn db(db: f32) -> f32 {
    (db * (std::f32::consts::LN_10 / 20.0)).exp()
}

/// A linear gain to decibels (-240 dB at silence).
#[inline]
pub fn to_db(gain: f32) -> f32 {
    20.0 * gain.max(1e-12).log10()
}

/// The feedback gain that makes a loop of `delay_samples` decay by 60 dB in `rt60` seconds.
#[inline]
pub fn decay_gain(delay_samples: f32, rt60: f32, sample_rate: f32) -> f32 {
    10f32.powf(-3.0 * delay_samples / (rt60.max(0.01) * sample_rate))
}
