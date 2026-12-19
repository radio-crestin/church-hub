//! Where a track's spectrum sticks out: narrow ringing peaks (a resonance, a feedback-prone frequency) and broad
//! build-ups (mud, boxiness, harshness), from its long-term spectrum.

use super::bands::{band_of, BANDS, CENTRES};
use crate::dsp::peaks::{find_peaks, PeakOptions};
use crate::dsp::stats::median;
use crate::spectrum::{log_grid, smooth_power};
use crate::util::power_to_db;
use serde::Serialize;

/// The range the peaks are looked for in.
const LOW_HZ: f64 = 60.0;
const HIGH_HZ: f64 = 16_000.0;
/// A peak this far over the octave around it is reported.
const RINGING_DB: f64 = 6.0;
/// Narrower than this (Q) rings; feedback-prone when also this much over its surroundings.
const RINGING_Q: f64 = 8.0;
const FEEDBACK_Q: f64 = 15.0;
const FEEDBACK_DB: f64 = 10.0;
/// A third-octave band this far over the median of the bands two octaves either side (symmetric, so a tilted
/// spectrum's slope cancels out) is a build-up.
const BUILDUP_DB: f64 = 5.0;
const BUILDUP_SPAN: usize = 6;
const MOST: usize = 5;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Ringing {
    pub hz: f64,
    /// dB over the octave-smoothed spectrum around it.
    pub excess_db: f64,
    /// Centre over its -3 dB width.
    pub q: f64,
    pub feedback_risk: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Buildup {
    pub hz: f64,
    pub excess_db: f64,
}

fn round(value: f64, places: i32) -> f64 {
    let scale = 10f64.powi(places);
    (value * scale).round() / scale
}

/// The -3 dB width around bin `peak`, in Hz, read on the raw bins (one bin at least).
fn width_hz(power: &[f64], peak: usize, bin_hz: f64) -> f64 {
    let half = power[peak] / 2.0;
    let left = (0..peak).rev().find(|&i| power[i] < half).unwrap_or(0);
    let right = (peak + 1..power.len()).find(|&i| power[i] < half).unwrap_or(power.len() - 1);
    ((right - left).saturating_sub(1)).max(1) as f64 * bin_hz
}

/// Narrow peaks over the octave-smoothed spectrum, loudest first.
pub fn ringing(welch: &[f64], rate: u32) -> Vec<Ringing> {
    let n = (welch.len() - 1) * 2;
    let bin_hz = rate as f64 / n as f64;
    let freqs: Vec<f64> = (0..welch.len()).map(|k| k as f64 * bin_hz).collect();
    let grid = log_grid(LOW_HZ, HIGH_HZ.min(rate as f64 * 0.45), 48);
    let fine = smooth_power(&freqs, welch, &grid, 48.0);
    let broad = smooth_power(&freqs, welch, &grid, 1.0);
    let excess: Vec<f64> = fine.iter().zip(&broad).map(|(f, b)| power_to_db(*f) - power_to_db(*b)).collect();
    let peaks = find_peaks(&excess, &PeakOptions { height: Some(RINGING_DB), distance: Some(8.0), prominence: Some(3.0) });
    let mut found: Vec<Ringing> = peaks
        .indices
        .iter()
        .filter_map(|&i| {
            // the bin that peaks within the grid point's 1/48 octave
            let lo = ((grid[i] / 2f64.powf(1.0 / 96.0)) / bin_hz).floor() as usize;
            let hi = (((grid[i] * 2f64.powf(1.0 / 96.0)) / bin_hz).ceil() as usize).min(welch.len() - 1);
            let peak = (lo..=hi).max_by(|&a, &b| welch[a].total_cmp(&welch[b]))?;
            let hz = peak as f64 * bin_hz;
            let q = hz / width_hz(welch, peak, bin_hz);
            (q >= RINGING_Q).then(|| Ringing {
                hz: round(hz, 0),
                excess_db: round(excess[i], 1),
                q: round(q, 1),
                feedback_risk: q >= FEEDBACK_Q && excess[i] >= FEEDBACK_DB,
            })
        })
        .collect();
    found.sort_by(|a, b| b.excess_db.total_cmp(&a.excess_db));
    found.truncate(MOST);
    found
}

/// Third-octave bands well over the bands around them (80 Hz to 8 kHz), loudest first; a band a ringing peak
/// explains is left out.
pub fn buildups(band_db: &[f64; BANDS], ringing: &[Ringing]) -> Vec<Buildup> {
    let rung: Vec<usize> = ringing.iter().filter_map(|r| band_of(r.hz)).collect();
    let mut found: Vec<Buildup> = (0..BANDS)
        .filter(|&k| (80.0..=8000.0).contains(&CENTRES[k]) && !rung.contains(&k) && band_db[k].is_finite())
        .filter_map(|k| {
            let around: Vec<f64> = (k.saturating_sub(BUILDUP_SPAN)..=(k + BUILDUP_SPAN).min(BANDS - 1)).map(|j| band_db[j]).collect();
            let excess = band_db[k] - median(&around);
            (excess >= BUILDUP_DB).then(|| Buildup { hz: CENTRES[k], excess_db: round(excess, 1) })
        })
        .collect();
    found.sort_by(|a, b| b.excess_db.total_cmp(&a.excess_db));
    found.truncate(MOST);
    found
}
