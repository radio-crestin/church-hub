//! Early reflections from the energy-time curve, matched to image-source paths over the room's real surfaces.

use crate::directivity::off_axis_db;
use crate::dsp::envelope;
use crate::dsp::filter::{butter, sosfiltfilt, Band};
use crate::dsp::peaks::{find_peaks, PeakOptions};
use crate::dsp::stats::argmax;
use crate::geometry::{vec, ReflectionPath, RoomModel};
use crate::util::{round, Result, SPEED_OF_SOUND};
use crate::vec3::Vec3;
use serde_json::{json, Value};

pub const WINDOW_MS: f64 = 30.0;
pub const THRESHOLD_DB: f64 = -15.0;
pub const MATCH_TOLERANCE_M: f64 = 0.35;
pub const PREDICTED_FLOOR_DB: f64 = -30.0;

/// Hilbert envelope of the IR band-limited to 500 Hz - 8 kHz (where reflections are audible as such).
pub fn etc_envelope(ir: &[f64], fs: f64) -> Vec<f64> {
    let hi = 8000f64.min(0.45 * fs);
    let sos = butter(4, Band::Bandpass(500.0, hi), fs);
    envelope(&sosfiltfilt(&sos, ir))
}

/// An image-source path with its predicted level relative to the direct sound.
#[derive(Clone, Debug)]
pub struct PredictedPath {
    pub path: ReflectionPath,
    pub level_db: f64,
    pub delay_ms: f64,
}

pub fn describe(path: &ReflectionPath) -> String {
    path.surfaces.join(" then ")
}

/// Image-source paths up to second order and the reflection window, with a predicted level relative to the
/// direct sound (distance, surfaces, directivity).
pub fn predicted_paths(model: &RoomModel, speaker: &Value, mic_pos: Vec3) -> Result<Vec<PredictedPath>> {
    predicted_paths_within(model, speaker, mic_pos, 2, WINDOW_MS / 1000.0 * SPEED_OF_SOUND)
}

pub fn predicted_paths_within(model: &RoomModel, speaker: &Value, rcv: Vec3, max_order: usize, max_extra_m: f64) -> Result<Vec<PredictedPath>> {
    let src = vec(&speaker["position"])?;
    let direct = (src - rcv).norm();
    let direct_db = off_axis_db(speaker, rcv - src);
    let mut out = Vec::new();
    for path in model.reflection_paths(src, rcv, max_order, 1000.0) {
        if path.extra_path_m > max_extra_m {
            continue;
        }
        let level = 20.0 * (direct / path.path_m * path.gain.max(1e-6)).log10() + off_axis_db(speaker, path.departure) - direct_db;
        if level < PREDICTED_FLOOR_DB {
            continue;
        }
        let delay_ms = 1000.0 * path.extra_path_m / SPEED_OF_SOUND;
        out.push(PredictedPath { path, level_db: level, delay_ms });
    }
    Ok(out)
}

pub fn path_summary(p: &PredictedPath) -> Value {
    json!({
        "surface": describe(&p.path), "surfaces": p.path.surfaces, "order": p.path.order,
        "delayMs": round(p.delay_ms, 2), "extraPathM": round(p.path.extra_path_m, 2),
        "predictedLevelDb": round(p.level_db, 1),
        "reflectionPoints": p.path.points.iter().map(|v| v.as_point()).collect::<Vec<_>>(),
    })
}

/// Among predicted paths whose length fits, the one predicted loudest.
pub fn match_path(extra_path_m: f64, paths: &[PredictedPath]) -> Option<&PredictedPath> {
    let fits = |p: &&PredictedPath| {
        (p.path.extra_path_m - extra_path_m).abs() <= MATCH_TOLERANCE_M.max(0.1 * p.path.extra_path_m)
    };
    paths.iter().filter(fits).reduce(|best, p| if p.level_db > best.level_db { p } else { best })
}

/// The strongest reflections (up to max_count, 8 in the Python) in the 30 ms after the direct sound, by delay:
/// [{delayMs, extraPathM, levelDb, surface, ...the matched path}].
pub fn early_reflections(
    ir: &[f64],
    fs: f64,
    peak_index: usize,
    speaker: Option<&Value>,
    mic_pos: Option<Vec3>,
    model: Option<&RoomModel>,
    max_count: usize,
) -> Result<Vec<Value>> {
    let env = etc_envelope(ir, fs);
    let reach = (0.001 * fs) as usize;
    let lo = peak_index.saturating_sub(reach);
    let hi = (peak_index + reach + 1).min(env.len());
    if lo >= hi {
        return Ok(vec![]);
    }
    let direct_index = lo + argmax(&env[lo..hi]);
    let direct = env[direct_index];
    let start = direct_index + (0.0006 * fs) as usize;
    let stop = env.len().min(direct_index + (WINDOW_MS / 1000.0 * fs) as usize);
    if stop <= start + 2 || direct <= 0.0 {
        return Ok(vec![]);
    }
    let options = PeakOptions {
        height: Some(direct * 10f64.powf(THRESHOLD_DB / 20.0)),
        distance: Some(((0.0005 * fs) as usize).max(1) as f64),
        prominence: None,
    };
    let peaks = find_peaks(&env[start..stop], &options);
    let paths = match (model, speaker, mic_pos) {
        (Some(model), Some(speaker), Some(mic)) if speaker.get("position").is_some_and(|p| !p.is_null()) => {
            predicted_paths(model, speaker, mic)?
        }
        _ => vec![],
    };

    let mut found: Vec<(f64, f64, Value)> = Vec::new();
    for (&i, &amp) in peaks.indices.iter().zip(&peaks.heights) {
        let delay_ms = 1000.0 * (start + i - direct_index) as f64 / fs;
        let extra_m = delay_ms / 1000.0 * SPEED_OF_SOUND;
        let level = round(20.0 * (amp / direct).log10(), 1);
        let mut item = json!({"delayMs": round(delay_ms, 2), "extraPathM": round(extra_m, 2), "levelDb": level,
                              "surface": null});
        if let Some(matched) = match_path(extra_m, &paths) {
            let summary = path_summary(matched);
            let points = summary["reflectionPoints"].clone();
            item["surface"] = summary["surface"].clone();
            item["surfaces"] = summary["surfaces"].clone();
            item["order"] = summary["order"].clone();
            item["predictedExtraPathM"] = summary["extraPathM"].clone();
            item["predictedLevelDb"] = summary["predictedLevelDb"].clone();
            item["reflectionPoint"] = points[0].clone();
            item["reflectionPoints"] = points;
        }
        found.push((level, round(delay_ms, 2), item));
    }
    found.sort_by(|a, b| b.0.total_cmp(&a.0));
    found.truncate(max_count);
    found.sort_by(|a, b| a.1.total_cmp(&b.1));
    Ok(found.into_iter().map(|(_, _, item)| item).collect())
}
