use crate::peq::{band_json, design_peq as fit_peq, PeqOptions};
use crate::util::{round, user_error, Result};
use serde::Deserialize;
use serde_json::{json, Value};

/// The reference band a full-range speaker's level is read in (analyze.rs MAIN_REF_BAND).
const MAIN_REF_BAND: (f64, f64) = (200.0, 2000.0);
/// Where the room's modes give way to its reverberant field, when the request doesn't say (analyze.rs's fallback).
const TRANSITION_HZ: f64 = 300.0;
const MIN_POINTS: usize = 8;

/// `designPeq {freqsHz, magnitudeDb, ...}`: the PEQ that brings a measured response to its target, as analyze
/// suggests it, for re-fitting to fewer bands (a mixer's) or another target. `nullsHz` are dips EQ must not fill.
/// Response: {bands: [{type, freqHz, gainDb, q, reason}], predictedDb, targetDb, refLevelDb, passband,
/// rmsErrorBeforeDb, rmsErrorAfterDb}.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DesignPeqRequest {
    pub freqs_hz: Vec<f64>,
    pub magnitude_db: Vec<f64>,
    #[serde(default)]
    pub max_bands: Option<usize>,
    /// "flat" or "house" (falling 1 dB per octave above 1 kHz).
    #[serde(default)]
    pub target_curve: Option<String>,
    #[serde(default)]
    pub min_freq: Option<f64>,
    #[serde(default)]
    pub max_freq: Option<f64>,
    #[serde(default)]
    pub transition_hz: Option<f64>,
    #[serde(default)]
    pub nulls_hz: Vec<f64>,
    #[serde(default)]
    pub ref_band_hz: Option<(f64, f64)>,
    #[serde(default = "default_rate")]
    pub sample_rate: f64,
}

fn default_rate() -> f64 {
    48000.0
}

pub fn design_peq(request: &Value) -> Result<Value> {
    let r: DesignPeqRequest = match serde_json::from_value(request.clone()) {
        Ok(r) => r,
        Err(e) => return user_error(format!("designPeq: {e}")),
    };
    let ascending = r.freqs_hz.windows(2).all(|w| w[1] > w[0]) && r.freqs_hz.first().is_some_and(|f| *f > 0.0);
    if r.freqs_hz.len() < MIN_POINTS || r.freqs_hz.len() != r.magnitude_db.len() || !ascending {
        return user_error(format!("designPeq: freqsHz (ascending, positive) and magnitudeDb need the same length, at least {MIN_POINTS}"));
    }
    if r.magnitude_db.iter().chain(&r.nulls_hz).any(|v| !v.is_finite()) {
        return user_error("designPeq: magnitudeDb and nullsHz must be finite");
    }
    if !(8000.0..=768_000.0).contains(&r.sample_rate) {
        return user_error(format!("designPeq: sampleRate {} is not an audio rate", r.sample_rate));
    }
    let defaults = PeqOptions::default();
    let options = PeqOptions {
        max_bands: r.max_bands.unwrap_or(defaults.max_bands).min(16),
        target_curve: r.target_curve.unwrap_or(defaults.target_curve),
        min_freq: r.min_freq.unwrap_or(defaults.min_freq),
        max_freq: r.max_freq.unwrap_or(defaults.max_freq),
    };
    let transition = r.transition_hz.unwrap_or(TRANSITION_HZ);
    let peq = fit_peq(&r.freqs_hz, &r.magnitude_db, transition, &r.nulls_hz, &options, r.ref_band_hz.unwrap_or(MAIN_REF_BAND), r.sample_rate);
    let rounded = |values: &[f64]| values.iter().map(|v| round(*v, 2)).collect::<Vec<_>>();
    Ok(json!({
        "bands": peq.bands.iter().map(|(b, reason)| band_json(b, reason)).collect::<Vec<_>>(),
        "predictedDb": rounded(&peq.predicted_db), "targetDb": rounded(&peq.target_db),
        "refLevelDb": round(peq.ref_level_db, 2), "passband": [round(peq.passband.0, 1), round(peq.passband.1, 1)],
        "rmsErrorBeforeDb": round(peq.rms_error_before_db, 2), "rmsErrorAfterDb": round(peq.rms_error_after_db, 2),
    }))
}
