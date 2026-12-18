//! Test signals and deconvolution: exponential (Farina) sweep, its analytic inverse, pink noise (signals.py).

use crate::dsp::fft::{irfft, next_pow2, rfft, rfftfreq};
use crate::dsp::rng::Rng;
use crate::dsp::{fftconvolve, stats, Complex64};
use crate::util::{db_to_amp, user_error, Result};
use serde_json::Value;
use std::f64::consts::PI;

/// Silence before the sweep: gives a clean noise-floor estimate.
pub const PRE_SILENCE_S: f64 = 0.2;
/// The longest sweep, and the longest silence after it, a config may ask for (s).
pub const MAX_SECONDS: f64 = 60.0;

#[derive(Debug, Clone, PartialEq)]
pub struct SweepSpec {
    pub f1: f64,
    pub f2: f64,
    pub duration_s: f64,
    pub level_dbfs: f64,
    pub fade_s: f64,
    pub silence_s: f64,
}

impl Default for SweepSpec {
    fn default() -> Self {
        Self { f1: 20.0, f2: 20000.0, duration_s: 5.0, level_dbfs: -20.0, fade_s: 0.05, silence_s: 1.5 }
    }
}

impl SweepSpec {
    pub fn from_config(cfg: Option<&Value>, sample_rate: u32) -> Result<Self> {
        let number = |key: &str, default: f64| -> Result<f64> {
            match cfg.and_then(|c| c.get(key)) {
                None | Some(Value::Null) => Ok(default),
                Some(Value::Number(n)) => Ok(n.as_f64().unwrap_or(default)),
                Some(Value::String(s)) => s.trim().parse().or_else(|_| user_error(format!("could not convert string to float: '{s}'"))),
                Some(other) => user_error(format!("sweep.{key} must be a number, not {other}")),
            }
        };
        let mut spec = Self {
            f1: number("f1", 20.0)?,
            f2: number("f2", 20000.0)?,
            duration_s: number("durationS", 5.0)?,
            level_dbfs: number("levelDbfs", -20.0)?,
            fade_s: number("fadeS", 0.05)?,
            silence_s: number("silenceS", 1.5)?,
        };
        spec.f2 = spec.f2.min(0.45 * sample_rate as f64);
        spec.check()?;
        Ok(spec)
    }

    /// Refuses a sweep that can't be played or deconvolved: a NaN or infinite value, a level over full scale,
    /// a length past MAX_SECONDS, or a band under two octaves (the inverse filter is normalised between 2·f1
    /// and f2/2, empty below that: a NaN impulse response).
    fn check(&self) -> Result<()> {
        let values = [
            ("f1", self.f1),
            ("f2", self.f2),
            ("durationS", self.duration_s),
            ("levelDbfs", self.level_dbfs),
            ("fadeS", self.fade_s),
            ("silenceS", self.silence_s),
        ];
        if let Some((key, _)) = values.iter().find(|(_, v)| !v.is_finite()) {
            return user_error(format!("sweep.{key} must be a finite number"));
        }
        if !(0.0 < self.f1 && self.f1 < self.f2) {
            return user_error("sweep needs 0 < f1 < f2 < 0.45 * sampleRate");
        }
        if self.f2 <= 4.0 * self.f1 {
            return user_error("sweep needs f2 above 4 × f1 (two octaves)");
        }
        if self.level_dbfs > 0.0 {
            return user_error("sweep.levelDbfs must be 0 dBFS or below");
        }
        if !(0.0 < self.duration_s && self.duration_s <= MAX_SECONDS) {
            return user_error(format!("sweep.durationS must be above 0 and at most {MAX_SECONDS} s"));
        }
        if !(0.0..self.duration_s / 2.0).contains(&self.fade_s) {
            return user_error("sweep.fadeS must be 0 or more and under half the sweep");
        }
        if !(0.0..=MAX_SECONDS).contains(&self.silence_s) {
            return user_error(format!("sweep.silenceS must be 0-{MAX_SECONDS} s"));
        }
        Ok(())
    }

    /// L in Farina's notation: seconds per e-fold of frequency.
    pub fn sweep_rate(&self) -> f64 {
        self.duration_s / (self.f2 / self.f1).ln()
    }
}

/// Half-Hann fade-in over the first `fade_in` samples and fade-out over the last `fade_out`.
pub fn half_hann_fades(x: &[f64], fade_in: usize, fade_out: usize) -> Vec<f64> {
    let mut y = x.to_vec();
    let fade_in = fade_in.min(y.len());
    for (i, v) in y[..fade_in].iter_mut().enumerate() {
        *v *= 0.5 - 0.5 * (PI * i as f64 / fade_in as f64).cos();
    }
    // numpy's y[-fade_out:] with fade_out > len covers the whole array, ramp aligned to its end.
    let fade_out_len = fade_out.min(y.len());
    let start = y.len() - fade_out_len;
    let offset = fade_out - fade_out_len;
    for (i, v) in y[start..].iter_mut().enumerate() {
        *v *= 0.5 + 0.5 * (PI * (offset + i + 1) as f64 / fade_out as f64).cos();
    }
    y
}

/// Unit-amplitude exponential sine sweep with half-Hann fades.
pub fn exp_sweep(spec: &SweepSpec, sample_rate: u32) -> Vec<f64> {
    let fs = sample_rate as f64;
    let n = crate::util::round_half_even(spec.duration_s * fs) as usize;
    let rate = spec.sweep_rate();
    let x: Vec<f64> = (0..n)
        .map(|i| {
            let t = i as f64 / fs;
            (2.0 * PI * spec.f1 * rate * ((t / rate).exp() - 1.0)).sin()
        })
        .collect();
    let fade = (spec.fade_s * fs) as usize;
    half_hann_fades(&x, fade, (fade / 5).max(1))
}

/// Time-reversed sweep with exponential amplitude compensation, normalised to 0 dB in band.
pub fn inverse_filter(sweep: &[f64], spec: &SweepSpec, sample_rate: u32) -> Vec<f64> {
    let fs = sample_rate as f64;
    let rate = spec.sweep_rate();
    let inverse: Vec<f64> = sweep.iter().rev().enumerate().map(|(i, v)| v * (-(i as f64 / fs) / rate).exp()).collect();
    let nfft = next_pow2(2.0 * sweep.len() as f64);
    let product: Vec<f64> = rfft(sweep, nfft).iter().zip(rfft(&inverse, nfft)).map(|(a, b)| (a * b).norm()).collect();
    let freqs = rfftfreq(nfft, 1.0 / fs);
    let band: Vec<f64> = freqs
        .iter()
        .zip(&product)
        .filter(|(&f, _)| f > 2.0 * spec.f1 && f < spec.f2 / 2.0)
        .map(|(_, &p)| p)
        .collect();
    let norm = stats::median(&band);
    inverse.iter().map(|v| v / norm).collect()
}

/// Playback buffer: pre-silence, sweep at the requested peak level, then silence for the decay.
pub fn stimulus(spec: &SweepSpec, sample_rate: u32) -> Vec<f64> {
    let fs = sample_rate as f64;
    let gain = db_to_amp(spec.level_dbfs);
    let mut out = vec![0.0; (PRE_SILENCE_S * fs) as usize];
    out.extend(exp_sweep(spec, sample_rate).iter().map(|v| v * gain));
    out.extend(std::iter::repeat_n(0.0, (spec.silence_s * fs) as usize));
    out
}

/// Linear impulse response from a recording of `stimulus(spec)`.
///
/// Time zero of the IR is the first sample of the sweep, so harmonic-distortion IRs (which land at negative
/// times) are discarded and arrival times include only propagation plus system latency.
pub fn deconvolve(recording: &[f64], spec: &SweepSpec, sample_rate: u32, ir_seconds: Option<f64>) -> Vec<f64> {
    let fs = sample_rate as f64;
    let unit = exp_sweep(spec, sample_rate);
    let inverse = inverse_filter(&unit, spec, sample_rate);
    let full = fftconvolve(recording, &inverse);
    let zero = (PRE_SILENCE_S * fs) as usize + unit.len() - 1;
    let seconds = ir_seconds.filter(|&s| s != 0.0).unwrap_or(spec.silence_s);
    let length = (seconds * fs) as usize;
    let gain = db_to_amp(spec.level_dbfs);
    let start = zero.min(full.len());
    let stop = (zero + length).min(full.len());
    let ir: Vec<f64> = full[start..stop].iter().map(|v| v / gain).collect();
    half_hann_fades(&ir, 0, (length / 20).max(1))
}

/// Pink (-3 dB/oct) noise normalised to unit RMS, generated in the frequency domain.
pub fn pink_noise(n: usize, rng: &mut Rng) -> Vec<f64> {
    let mut spectrum: Vec<Complex64> = rfft(&rng.standard_normal(n), n);
    for (k, v) in spectrum.iter_mut().enumerate() {
        *v /= (k.max(1) as f64).sqrt();
    }
    spectrum[0] = Complex64::new(0.0, 0.0);
    let x = irfft(&spectrum, n);
    let rms = (x.iter().map(|v| v * v).sum::<f64>() / n as f64).sqrt();
    x.iter().map(|v| v / rms).collect()
}

/// Pink noise burst whose RMS equals that of a sweep with the same peak level (peak - 3 dB).
pub fn noise_burst(level_dbfs: f64, seconds: f64, sample_rate: u32, rng: &mut Rng) -> Vec<f64> {
    let fs = sample_rate as f64;
    let n = (seconds * fs) as usize;
    let gain = db_to_amp(level_dbfs - 3.01);
    let burst: Vec<f64> = pink_noise(n, rng).iter().map(|v| v * gain).collect();
    let fade = (0.02 * fs) as usize;
    half_hann_fades(&burst, fade, fade).iter().map(|v| v.clamp(-0.99, 0.99)).collect()
}
