//! Measured room modes: peaks and dips below the transition frequency, matched to predicted modes.

use crate::dsp::peaks::{find_peaks, peak_widths, PeakOptions};
use crate::dsp::stats::{median, std};
use crate::util::round;
use serde_json::{json, Value};

pub const NULL_DEPTH_DB: f64 = 6.0;
pub const NULL_VARIATION_DB: f64 = 4.0;

/// A peak or dip of a response relative to its running-median baseline.
#[derive(Clone, Debug, PartialEq)]
pub struct Extremum {
    /// "peak" or "dip".
    pub kind: &'static str,
    pub freq_hz: f64,
    pub gain_db: f64,
    pub q: f64,
}

impl Extremum {
    pub fn to_json(&self) -> Value {
        json!({"type": self.kind, "freqHz": self.freq_hz, "gainDb": self.gain_db, "q": self.q})
    }
}

pub fn points_per_octave(grid: &[f64]) -> f64 {
    1.0 / (grid[1] / grid[0]).log2()
}

/// Running median over +-half_width_oct: the response with resonances removed.
pub fn baseline_db(grid: &[f64], magnitude_db: &[f64], half_width_oct: f64) -> Vec<f64> {
    let reach = (half_width_oct * points_per_octave(grid)).round_ties_even() as usize;
    let n = magnitude_db.len();
    let padded: Vec<f64> = (0..n + 2 * reach).map(|i| magnitude_db[i.saturating_sub(reach).min(n - 1)]).collect();
    padded.windows(2 * reach + 1).map(median).collect()
}

pub fn width_to_q(width_points: f64, ppo: f64) -> f64 {
    let half_oct = width_points / (2.0 * ppo);
    if half_oct > 0.0 {
        1.0 / (2f64.powf(half_oct) - 2f64.powf(-half_oct))
    } else {
        30.0
    }
}

/// Peaks and dips relative to the running-median baseline between f_lo and f_hi, by frequency.
pub fn find_extrema(grid: &[f64], magnitude_db: &[f64], f_lo: f64, f_hi: f64, min_peak_db: f64, min_dip_db: f64) -> Vec<Extremum> {
    let baseline = baseline_db(grid, magnitude_db, 0.5);
    let deviation: Vec<f64> = magnitude_db.iter().zip(&baseline).map(|(m, b)| m - b).collect();
    let region: Vec<usize> = (0..grid.len()).filter(|&i| grid[i] >= f_lo && grid[i] <= f_hi).collect();
    if region.len() < 5 {
        return vec![];
    }
    let ppo = points_per_octave(grid);
    let mut found = Vec::new();
    for (sign, kind, threshold) in [(1.0, "peak", min_peak_db), (-1.0, "dip", min_dip_db)] {
        let values: Vec<f64> = region.iter().map(|&i| sign * deviation[i]).collect();
        let options = PeakOptions { height: Some(threshold), prominence: Some(threshold * 0.75), distance: None };
        let peaks = find_peaks(&values, &options);
        for (&peak, &prominence) in peaks.indices.iter().zip(&peaks.prominences) {
            let rel_height = (3.0 / prominence).clamp(0.05, 1.0);
            let width = peak_widths(&values, &[peak], rel_height).widths[0];
            found.push(Extremum { kind, freq_hz: grid[region[peak]], gain_db: sign * values[peak], q: width_to_q(width, ppo) });
        }
    }
    found.sort_by(|a, b| a.freq_hz.total_cmp(&b.freq_hz));
    found
}

/// find_extrema with the Python's default thresholds (3 dB peaks, 4 dB dips).
pub fn find_extrema_default(grid: &[f64], magnitude_db: &[f64], f_lo: f64, f_hi: f64) -> Vec<Extremum> {
    find_extrema(grid, magnitude_db, f_lo, f_hi, 3.0, 4.0)
}

fn mode_freq(mode: &Value) -> f64 {
    mode["freqHz"].as_f64().unwrap_or(f64::NAN)
}

/// The predicted mode that explains a measured peak/dip: within tolerance, the one the speaker and mic
/// positions couple to most (when coupling is given), else the closest in frequency.
/// `predicted` is a mode listing ([{freqHz, label, kind, axis, order}]); the Python's default tolerance is 1/6 oct.
pub fn nearest_mode(freq_hz: f64, predicted: &[Value], tolerance_oct: f64, coupling: Option<&[f64]>) -> Option<Value> {
    let distance: Vec<f64> = predicted.iter().map(|m| (freq_hz / mode_freq(m)).log2().abs()).collect();
    let fitting: Vec<usize> = (0..predicted.len()).filter(|&i| distance[i] <= tolerance_oct).collect();
    let best = match coupling {
        Some(c) => {
            let key = |i: usize| (round(c[i].abs(), 1), -distance[i]);
            fitting.iter().copied().reduce(|best, i| if key(i) > key(best) { i } else { best })?
        }
        None => fitting.iter().copied().reduce(|best, i| if distance[i] < distance[best] { i } else { best })?,
    };
    let mode = &predicted[best];
    let mut out = json!({
        "freqHz": round(mode_freq(mode), 1), "label": mode["label"], "kind": mode["kind"],
        "axis": mode.get("axis").cloned().unwrap_or(Value::Null),
        "order": mode.get("order").cloned().unwrap_or(Value::Null),
        "deltaHz": round(freq_hz - mode_freq(mode), 1),
    });
    if let Some(c) = coupling {
        out["coupling"] = json!(round(c[best], 2));
    }
    Some(out)
}

/// Dips below the transition frequency that EQ must not fill: [{freqHz, depthDb, q, variationDb, reason}].
///
/// A null is deeper than ~6 dB and narrow (Q >= 2), or a dip whose depth varies a lot across mic positions.
pub fn find_nulls(grid: &[f64], average_db: &[f64], position_curves: &[Vec<f64>], transition_hz: f64, passband: (f64, f64)) -> Vec<Value> {
    let (lo, hi) = passband;
    let extrema = find_extrema(grid, average_db, lo.max(grid[0]), hi.min(transition_hz), 3.0, 3.0);
    let spread: Vec<f64> = if position_curves.len() > 1 {
        (0..grid.len()).map(|i| std(&position_curves.iter().map(|c| c[i]).collect::<Vec<_>>())).collect()
    } else {
        vec![0.0; grid.len()]
    };
    let mut nulls = Vec::new();
    for dip in extrema.iter().filter(|e| e.kind == "dip") {
        let depth = -dip.gain_db;
        let i = nearest_index(grid, dip.freq_hz);
        let variation = spread[i];
        let deep_and_narrow = depth >= NULL_DEPTH_DB && dip.q >= 2.0;
        let position_dependent = variation >= NULL_VARIATION_DB && depth >= 3.0;
        if deep_and_narrow || position_dependent {
            let reason = if deep_and_narrow { "deep narrow dip" } else { "varies across positions" };
            nulls.push(json!({"freqHz": dip.freq_hz, "depthDb": depth, "q": dip.q, "variationDb": variation,
                              "reason": reason}));
        }
    }
    nulls
}

/// np.argmin(np.abs(grid - f)).
fn nearest_index(grid: &[f64], f: f64) -> usize {
    let mut best = 0;
    for i in 1..grid.len() {
        if (grid[i] - f).abs() < (grid[best] - f).abs() {
            best = i;
        }
    }
    best
}

/// Combine peaks/dips seen by several speakers into one list of measured room modes:
/// [{type, freqHz, gainDb, q, speakerIds, nearestMode}] by frequency.
pub fn merge_room_modes(per_speaker: &[(String, Vec<Extremum>)], predicted: &[Value]) -> Vec<Value> {
    struct Merged {
        extremum: Extremum,
        speaker_ids: Vec<String>,
    }
    let mut merged: Vec<Merged> = Vec::new();
    for (speaker_id, extrema) in per_speaker {
        for e in extrema {
            let same = merged.iter_mut().find(|m| {
                m.extremum.kind == e.kind && (m.extremum.freq_hz / e.freq_hz).log2().abs() < 1.0 / 12.0
            });
            match same {
                Some(same) => {
                    same.speaker_ids.push(speaker_id.clone());
                    if e.gain_db.abs() > same.extremum.gain_db.abs() {
                        same.extremum = e.clone();
                    }
                }
                None => merged.push(Merged { extremum: e.clone(), speaker_ids: vec![speaker_id.clone()] }),
            }
        }
    }
    let mut out: Vec<(f64, Value)> = merged
        .into_iter()
        .map(|m| {
            let e = m.extremum;
            let freq = round(e.freq_hz, 1);
            let item = json!({"type": e.kind, "freqHz": freq, "gainDb": round(e.gain_db, 1), "q": round(e.q, 1),
                              "speakerIds": m.speaker_ids,
                              "nearestMode": nearest_mode(e.freq_hz, predicted, 1.0 / 6.0, None)});
            (freq, item)
        })
        .collect();
    out.sort_by(|a, b| a.0.total_cmp(&b.0));
    out.into_iter().map(|(_, item)| item).collect()
}
