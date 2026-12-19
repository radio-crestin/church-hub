//! The time and polarity between two mics on one source (a kick in and out, two guitar-cab mics, a pulpit mic and
//! a lapel), by GCC-PHAT: the cross-correlation with every frequency weighted the same, so its peak is sharp.

use crate::dsp::fft::{irfft, next_pow2, rfft};
use crate::dsp::Complex64;
use serde::Serialize;

/// Farthest delay looked for: 20 ms, about 7 m of path.
const MAX_LAG_MS: f64 = 20.0;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Delay {
    /// How much later `b` arrives than `a`, in ms (negative: earlier).
    pub delay_ms: f64,
    pub delay_samples: i64,
    /// `b`'s polarity against `a`'s.
    pub inverted: bool,
    /// How sharp the GCC-PHAT peak is, 0-1: under 0.1 the two hardly share a source and the delay means little.
    pub confidence: f64,
    /// Plain correlation as they are now (-1..1): near -1, they cancel when summed.
    pub correlation: f64,
}

pub fn delay(a: &[f32], b: &[f32], rate: u32) -> Delay {
    let len = a.len().min(b.len());
    let (a, b): (Vec<f64>, Vec<f64>) = (a[..len].iter().map(|&s| s as f64).collect(), b[..len].iter().map(|&s| s as f64).collect());
    let n = next_pow2((2 * len) as f64);
    let (fa, fb) = (rfft(&a, n), rfft(&b, n));
    let weighted: Vec<Complex64> = fa
        .iter()
        .zip(&fb)
        .map(|(x, y)| {
            let cross = x * y.conj();
            let magnitude = cross.norm();
            if magnitude > 1e-20 { cross / magnitude } else { Complex64::new(0.0, 0.0) }
        })
        .collect();
    let r = irfft(&weighted, n);
    let max_lag = ((MAX_LAG_MS / 1000.0 * rate as f64) as usize).min(len.saturating_sub(1));
    // r[k] peaks at k = -d when b is a delayed by d (circular: negative lags wrap to the end).
    let at = |lag: i64| if lag >= 0 { r[lag as usize] } else { r[(n as i64 + lag) as usize] };
    let best = (-(max_lag as i64)..=max_lag as i64).max_by(|&x, &y| at(x).abs().total_cmp(&at(y).abs())).unwrap_or(0);
    let delay_samples = -best;
    let peak = at(best);
    let energy = (a.iter().map(|v| v * v).sum::<f64>() * b.iter().map(|v| v * v).sum::<f64>()).sqrt();
    let correlation = if energy > 0.0 { a.iter().zip(&b).map(|(x, y)| x * y).sum::<f64>() / energy } else { 0.0 };
    Delay {
        delay_ms: (delay_samples as f64 / rate as f64 * 1000.0 * 100.0).round() / 100.0,
        delay_samples,
        inverted: peak < 0.0,
        confidence: (peak.abs().min(1.0) * 1000.0).round() / 1000.0,
        correlation: (correlation * 1000.0).round() / 1000.0,
    }
}
