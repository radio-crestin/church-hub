//! Biquads (RBJ cookbook) and their magnitude responses, plus crossover-style filters (filters.py).

use crate::dsp::filter::{butter, lfilter, sosfilt, Band, Sos};
use crate::dsp::Complex64;
use crate::util::{user_error, Result};
use std::f64::consts::PI;

pub const OCTAVE_BANDS: [u32; 8] = [63, 125, 250, 500, 1000, 2000, 4000, 8000];

/// (b, a) for "PEQ", "LShv" or "HShv" (RBJ Audio EQ Cookbook), normalised so a[0] = 1.
pub fn biquad_coefficients(kind: &str, freq_hz: f64, gain_db: f64, q: f64, sample_rate: f64) -> Result<([f64; 3], [f64; 3])> {
    let a_gain = 10f64.powf(gain_db / 40.0);
    let w0 = 2.0 * PI * freq_hz / sample_rate;
    let (cos_w0, sin_w0) = (w0.cos(), w0.sin());
    let alpha = sin_w0 / (2.0 * q);
    let (b, a) = match kind {
        "PEQ" => (
            [1.0 + alpha * a_gain, -2.0 * cos_w0, 1.0 - alpha * a_gain],
            [1.0 + alpha / a_gain, -2.0 * cos_w0, 1.0 - alpha / a_gain],
        ),
        "LShv" => {
            let sq = 2.0 * a_gain.sqrt() * alpha;
            (
                [
                    a_gain * ((a_gain + 1.0) - (a_gain - 1.0) * cos_w0 + sq),
                    2.0 * a_gain * ((a_gain - 1.0) - (a_gain + 1.0) * cos_w0),
                    a_gain * ((a_gain + 1.0) - (a_gain - 1.0) * cos_w0 - sq),
                ],
                [
                    (a_gain + 1.0) + (a_gain - 1.0) * cos_w0 + sq,
                    -2.0 * ((a_gain - 1.0) + (a_gain + 1.0) * cos_w0),
                    (a_gain + 1.0) + (a_gain - 1.0) * cos_w0 - sq,
                ],
            )
        }
        "HShv" => {
            let sq = 2.0 * a_gain.sqrt() * alpha;
            (
                [
                    a_gain * ((a_gain + 1.0) + (a_gain - 1.0) * cos_w0 + sq),
                    -2.0 * a_gain * ((a_gain - 1.0) + (a_gain + 1.0) * cos_w0),
                    a_gain * ((a_gain + 1.0) + (a_gain - 1.0) * cos_w0 - sq),
                ],
                [
                    (a_gain + 1.0) - (a_gain - 1.0) * cos_w0 + sq,
                    2.0 * ((a_gain - 1.0) - (a_gain + 1.0) * cos_w0),
                    (a_gain + 1.0) - (a_gain - 1.0) * cos_w0 - sq,
                ],
            )
        }
        _ => return user_error(format!("unknown filter type {kind}")),
    };
    Ok((b.map(|v| v / a[0]), a.map(|v| v / a[0])))
}

/// Magnitude response in dB of one biquad at the given frequencies.
pub fn biquad_db(kind: &str, freq_hz: f64, gain_db: f64, q: f64, freqs: &[f64], sample_rate: f64) -> Result<Vec<f64>> {
    let (b, a) = biquad_coefficients(kind, freq_hz, gain_db, q, sample_rate)?;
    Ok(freqs
        .iter()
        .map(|&f| {
            let z = Complex64::new(0.0, -2.0 * PI * f / sample_rate).exp();
            let z2 = z * z;
            let num = b[0] + z * b[1] + z2 * b[2];
            let den = a[0] + z * a[1] + z2 * a[2];
            20.0 * (num / den).norm().max(1e-12).log10()
        })
        .collect())
}

/// One PEQ band as the Python passes it around: {"type", "freqHz", "gainDb", "q"}.
#[derive(Debug, Clone, PartialEq)]
pub struct BandSpec {
    pub kind: String,
    pub freq_hz: f64,
    pub gain_db: f64,
    pub q: f64,
}

/// Summed response in dB of several bands.
pub fn bands_db(bands: &[BandSpec], freqs: &[f64], sample_rate: f64) -> Result<Vec<f64>> {
    let mut total = vec![0.0; freqs.len()];
    for band in bands {
        let db = biquad_db(&band.kind, band.freq_hz, band.gain_db, band.q, freqs, sample_rate)?;
        total.iter_mut().zip(db).for_each(|(t, v)| *t += v);
    }
    Ok(total)
}

pub fn apply_biquad(x: &[f64], kind: &str, freq_hz: f64, gain_db: f64, q: f64, sample_rate: f64) -> Result<Vec<f64>> {
    let (b, a) = biquad_coefficients(kind, freq_hz, gain_db, q, sample_rate)?;
    Ok(lfilter(&b, &a, x))
}

/// 4th-order Linkwitz-Riley low/high pass (two cascaded 2nd-order Butterworths); kind is "lowpass" or "highpass".
pub fn linkwitz_riley(x: &[f64], freq_hz: f64, kind: &str, sample_rate: f64) -> Result<Vec<f64>> {
    let Some(band) = Band::from_kind(kind, freq_hz) else { return user_error(format!("unknown filter kind {kind}")) };
    let sos = butter(2, band, sample_rate);
    Ok(sosfilt(&sos, &sosfilt(&sos, x)))
}

pub fn octave_band_sos(center_hz: f64, sample_rate: f64) -> Sos {
    let lo = center_hz / 2f64.sqrt();
    let hi = (center_hz * 2f64.sqrt()).min(0.45 * sample_rate);
    butter(3, Band::Bandpass(lo, hi), sample_rate)
}
