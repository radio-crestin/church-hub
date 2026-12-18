//! Frequency responses: FFT of an IR, log-frequency grids and fractional-octave smoothing (spectrum.py).

use crate::dsp::fft::{next_pow2, rfft, rfftfreq};
use crate::dsp::{stats, Complex64};
use crate::signals::half_hann_fades;
use crate::util::{power_to_db, round_half_even, user_error, Result};

pub const SMOOTHING: [(&str, u32); 6] = [("1/1", 1), ("1/3", 3), ("1/6", 6), ("1/12", 12), ("1/24", 24), ("1/48", 48)];

pub fn smoothing_fraction(name: &str) -> Result<u32> {
    match SMOOTHING.iter().find(|(n, _)| *n == name) {
        Some((_, fraction)) => Ok(*fraction),
        None => {
            let names: Vec<&str> = SMOOTHING.iter().map(|(n, _)| *n).collect();
            user_error(format!("smoothing must be one of {}", names.join(", ")))
        }
    }
}

pub fn log_grid(f_min: f64, f_max: f64, per_octave: u32) -> Vec<f64> {
    let octaves = (f_max / f_min).log2();
    let count = round_half_even(octaves * per_octave as f64) as usize + 1;
    (0..count).map(|k| f_min * 2f64.powf(k as f64 / per_octave as f64)).collect()
}

/// Complex spectrum of the IR (fade-out applied), zero-padded to <= min_resolution_hz bins.
pub fn transfer_function(ir: &[f64], fs: u32, min_resolution_hz: f64) -> (Vec<f64>, Vec<Complex64>) {
    let h = half_hann_fades(ir, 0, (ir.len() / 10).max(1));
    let nfft = next_pow2((h.len() as f64).max(fs as f64 / min_resolution_hz));
    (rfftfreq(nfft, 1.0 / fs as f64), rfft(&h, nfft))
}

/// Average power over +-1/(2*fraction) octave around each grid frequency.
pub fn smooth_power(freqs: &[f64], power: &[f64], grid: &[f64], fraction: f64) -> Vec<f64> {
    let mut cumulative = vec![0.0];
    cumulative.extend(stats::cumsum(power));
    let half = 2f64.powf(1.0 / (2.0 * fraction));
    grid.iter()
        .map(|&g| {
            let lo = stats::searchsorted_left(freqs, g / half);
            let hi = stats::searchsorted_right(freqs, g * half);
            if hi > lo {
                (cumulative[hi] - cumulative[lo]) / (hi - lo) as f64
            } else {
                stats::interp(g, freqs, power)
            }
        })
        .collect()
}

pub fn smoothed_db(freqs: &[f64], spectrum: &[Complex64], grid: &[f64], fraction: f64) -> Vec<f64> {
    let power: Vec<f64> = spectrum.iter().map(|c| c.norm().powi(2)).collect();
    smooth_power(freqs, &power, grid, fraction).into_iter().map(power_to_db).collect()
}

pub fn response_db(ir: &[f64], fs: u32, grid: &[f64], fraction: f64) -> Vec<f64> {
    let (freqs, spectrum) = transfer_function(ir, fs, 0.5);
    smoothed_db(&freqs, &spectrum, grid, fraction)
}

/// Response of the direct sound only: Hann-tapered window from 1 ms before to gate_ms after the peak.
/// Returns the response and the frequency above which it is valid.
pub fn gated_response_db(ir: &[f64], fs: u32, peak_index: usize, grid: &[f64], fraction: f64, gate_ms: f64) -> (Vec<f64>, f64) {
    let rate = fs as f64;
    let (pre, post) = ((0.001 * rate) as usize, (gate_ms / 1000.0 * rate) as usize);
    let start = peak_index.saturating_sub(pre);
    let stop = (peak_index + post).min(ir.len()).max(start);
    let segment = &ir[start..stop];
    let segment = half_hann_fades(segment, pre.min(segment.len() / 4), (post / 2).max(1));
    let (freqs, spectrum) = transfer_function(&segment, fs, 0.5);
    (smoothed_db(&freqs, &spectrum, grid, fraction), 1000.0 / gate_ms)
}

/// Power-mean level of a response between lo and hi Hz (NaN when no grid point is inside).
pub fn band_mean_db(grid: &[f64], magnitude_db: &[f64], lo: f64, hi: f64) -> f64 {
    let powers: Vec<f64> = grid
        .iter()
        .zip(magnitude_db)
        .filter(|(&f, _)| f >= lo && f <= hi)
        .map(|(_, &db)| 10f64.powf(db / 10.0))
        .collect();
    if powers.is_empty() {
        return f64::NAN;
    }
    power_to_db(stats::mean(&powers))
}

/// Power average of several dB curves, point by point.
pub fn power_average_db(curves: &[Vec<f64>]) -> Vec<f64> {
    let n = curves[0].len();
    (0..n)
        .map(|i| {
            // np.mean(axis=0) adds the rows in order.
            let total = curves.iter().fold(0.0, |acc, c| acc + 10f64.powf(c[i] / 10.0));
            power_to_db(total / curves.len() as f64)
        })
        .collect()
}

/// `fraction` smoothing below the transition frequency, broader smoothing above, crossfaded over an octave.
pub fn variable_smoothing_db(freqs: &[f64], spectrum: &[Complex64], grid: &[f64], fraction: f64, transition_hz: f64, high_fraction: f64) -> Vec<f64> {
    let low = smoothed_db(freqs, spectrum, grid, fraction);
    if high_fraction >= fraction {
        return low;
    }
    let high = smoothed_db(freqs, spectrum, grid, high_fraction);
    grid.iter()
        .zip(low.iter().zip(&high))
        .map(|(&g, (l, h))| {
            let blend = (g / transition_hz).log2().clamp(0.0, 1.0);
            (1.0 - blend) * l + blend * h
        })
        .collect()
}
