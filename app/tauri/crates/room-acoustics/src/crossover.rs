//! Sub-to-main crossover alignment: the delay and polarity that make them sum best (crossover.py).

use crate::dsp::fft::{next_pow2, rfft, rfftfreq};
use crate::dsp::{stats, Complex64};
use crate::signals::half_hann_fades;
use crate::util::{round, user_error, Result};
use serde_json::{json, Value};

pub const DELAY_RANGE_MS: f64 = 10.0;
pub const DELAY_STEP_MS: f64 = 0.02;
pub const TIE_DB: f64 = 0.05;

/// Frequency where the sub's level falls below the main's (searching upward).
pub fn estimate_crossover(grid: &[f64], sub_db: &[f64], main_db: &[f64], lo: f64, hi: f64) -> Option<f64> {
    let band: Vec<usize> = (0..grid.len()).filter(|&i| grid[i] >= lo && grid[i] <= hi).collect();
    let diff: Vec<f64> = band.iter().map(|&i| sub_db[i] - main_db[i]).collect();
    for k in 1..band.len() {
        if diff[k - 1] >= 0.0 && 0.0 > diff[k] {
            let (f0, f1) = (grid[band[k - 1]], grid[band[k]]);
            let t = diff[k - 1] / (diff[k - 1] - diff[k]);
            return Some(f0 * (f1 / f0).powf(t));
        }
    }
    None
}

fn windowed_spectrum(ir: &[f64], fs: u32, end_index: usize, nfft: usize) -> Vec<Complex64> {
    let h = half_hann_fades(&ir[..end_index.min(ir.len())], 0, ((0.03 * fs as f64) as usize).max(1));
    rfft(&h, nfft)
}

/// Weighted energy of main + sign*sub*e^{-j w tau} for each candidate delay.
fn sum_energy(h_main: &[Complex64], h_sub: &[Complex64], omega: &[f64], weights: &[f64], delays_s: &[f64], sign: f64) -> Vec<f64> {
    delays_s
        .iter()
        .map(|&tau| {
            let terms: Vec<f64> = (0..omega.len())
                .map(|k| {
                    let phase = Complex64::new(0.0, -(tau * omega[k])).exp();
                    let total = h_main[k] + h_sub[k] * sign * phase;
                    weights[k] * total.norm().powi(2)
                })
                .collect();
            stats::sum(&terms)
        })
        .collect()
}

/// np.arange(start, stop, step) for floats: numpy fills start + i * (second - first).
pub fn arange(start: f64, stop: f64, step: f64) -> Vec<f64> {
    let count = ((stop - start) / step).ceil().max(0.0) as usize;
    let delta = (start + step) - start;
    (0..count).map(|i| if i == 0 { start } else { start + i as f64 * delta }).collect()
}

/// numpy's ndarray.round(digits): scale, round half to even, unscale (not Python's exact round()).
pub fn np_round(x: f64, digits: i32) -> f64 {
    let scale = 10f64.powi(digits);
    (x * scale).round_ties_even() / scale
}

fn weighted_power(weights: &[f64], h: &[Complex64]) -> f64 {
    stats::sum(&weights.iter().zip(h).map(|(w, c)| w * c.norm().powi(2)).collect::<Vec<_>>())
}

/// The best sub delay and polarity for main/sub IR pairs measured at the same mic positions:
/// {subDelayMs, invertSub, sumGainDb, phaseDiffDeg, curve}. A UserError when the octave around the crossover holds
/// no FFT bin (a crossover under ~1.5 Hz, or not a number).
pub fn align(pairs: &[(&[f64], &[f64])], fs: u32, crossover_hz: f64) -> Result<Value> {
    let nfft = next_pow2(fs as f64);
    let freqs = rfftfreq(nfft, 1.0 / fs as f64);
    let band: Vec<usize> = (0..freqs.len()).filter(|&i| freqs[i] >= crossover_hz / 2.0 && freqs[i] <= crossover_hz * 2.0).collect();
    if band.is_empty() || pairs.is_empty() {
        return user_error(format!("crossoverHz {crossover_hz} leaves no band to align the sub in: give the crossover in Hz (30-500)"));
    }
    let omega: Vec<f64> = band.iter().map(|&i| 2.0 * std::f64::consts::PI * freqs[i]).collect();
    let weights: Vec<f64> = band.iter().map(|&i| 1.0 / freqs[i]).collect();
    let delays_ms = arange(-DELAY_RANGE_MS, DELAY_RANGE_MS + DELAY_STEP_MS / 2.0, DELAY_STEP_MS);
    let delays_s: Vec<f64> = delays_ms.iter().map(|d| d / 1000.0).collect();
    let mut normal = vec![0.0; delays_ms.len()];
    let mut inverted = vec![0.0; delays_ms.len()];
    let mut reference = 0.0;
    let mut phase_diff = None;
    for (k, (main_ir, sub_ir)) in pairs.iter().enumerate() {
        let abs = |x: &[f64]| x.iter().map(|v| v.abs()).collect::<Vec<_>>();
        let first = stats::argmax(&abs(main_ir)).min(stats::argmax(&abs(sub_ir)));
        let end = main_ir.len().min(sub_ir.len()).min(first + (0.1 * fs as f64) as usize);
        let pick = |spectrum: Vec<Complex64>| band.iter().map(|&i| spectrum[i]).collect::<Vec<_>>();
        let h_main = pick(windowed_spectrum(main_ir, fs, end, nfft));
        let h_sub = pick(windowed_spectrum(sub_ir, fs, end, nfft));
        let level = (weighted_power(&weights, &h_main) / weighted_power(&weights, &h_sub).max(1e-30)).sqrt();
        let h_sub: Vec<Complex64> = h_sub.iter().map(|c| c * level).collect();
        let norm_terms: Vec<f64> = (0..band.len()).map(|i| weights[i] * (h_main[i].norm().powi(2) + h_sub[i].norm().powi(2))).collect();
        let norm = stats::sum(&norm_terms);
        for (totals, sign) in [(&mut normal, 1.0), (&mut inverted, -1.0)] {
            let energy = sum_energy(&h_main, &h_sub, &omega, &weights, &delays_s, sign);
            totals.iter_mut().zip(energy).for_each(|(t, e)| *t += e / norm);
        }
        reference += sum_energy(&h_main, &h_sub, &omega, &weights, &[0.0], 1.0)[0] / norm;
        if k == 0 {
            let offsets: Vec<f64> = band.iter().map(|&i| (freqs[i] - crossover_hz).abs()).collect();
            let i = stats::argmin(&offsets);
            phase_diff = Some((h_sub[i] / h_main[i]).arg().to_degrees());
        }
    }

    let best_value = stats::max(&normal).max(stats::max(&inverted));
    let tolerance = best_value * (1.0 - 10f64.powf(-TIE_DB / 10.0));
    // Within the tie tolerance prefer the smallest delay, then normal polarity, then the earlier delay.
    let mut choices: Vec<(f64, u8, f64)> = vec![];
    for (totals, sign_rank) in [(&normal, 0u8), (&inverted, 1u8)] {
        for (i, &t) in totals.iter().enumerate() {
            if t >= best_value - tolerance {
                choices.push((delays_ms[i].abs(), sign_rank, delays_ms[i]));
            }
        }
    }
    let (_, best_rank, best_delay) = choices.into_iter().min_by(|a, b| a.partial_cmp(b).unwrap()).expect("a best delay");
    let best_totals = if best_rank == 0 { &normal } else { &inverted };
    let offsets: Vec<f64> = delays_ms.iter().map(|d| (d - best_delay).abs()).collect();
    let best_energy = best_totals[stats::argmin(&offsets)];
    let curve_db = |totals: &[f64]| -> Vec<f64> {
        totals.iter().step_by(10).map(|t| np_round(10.0 * (t / pairs.len() as f64).log10(), 2)).collect()
    };
    Ok(json!({
        "subDelayMs": round(best_delay, 2),
        "invertSub": best_rank == 1,
        "sumGainDb": round(10.0 * (best_energy / reference.max(1e-30)).log10(), 2),
        "phaseDiffDeg": phase_diff.map(|p| round(p, 1)),
        "curve": {"delayMs": delays_ms.iter().step_by(10).map(|d| np_round(*d, 2)).collect::<Vec<_>>(),
                  "normalDb": curve_db(&normal),
                  "invertedDb": curve_db(&inverted)},
    }))
}
