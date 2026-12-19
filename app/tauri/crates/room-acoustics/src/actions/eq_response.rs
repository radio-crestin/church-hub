use crate::filters::{bands_db, BandSpec};
use crate::peq::band_spec;
use crate::spectrum::log_grid;
use crate::util::{round, user_error, Result};
use serde::Deserialize;
use serde_json::{json, Value};

/// `eqResponse {bands, freqsHz?, sampleRate?}`: what a set of EQ bands ({type, freqHz, gainDb, q}, the suggestions'
/// shape) does together, in dB at `freqsHz` (default 20 Hz - 20 kHz, 24 per octave). Response: {freqsHz, db}.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct EqResponseRequest {
    pub bands: Vec<Value>,
    #[serde(default)]
    pub freqs_hz: Option<Vec<f64>>,
    #[serde(default = "default_rate")]
    pub sample_rate: f64,
}

fn default_rate() -> f64 {
    48000.0
}

pub fn eq_response(request: &Value) -> Result<Value> {
    let request: EqResponseRequest = match serde_json::from_value(request.clone()) {
        Ok(r) => r,
        Err(e) => return user_error(format!("eqResponse: {e}")),
    };
    if !(8000.0..=768_000.0).contains(&request.sample_rate) {
        return user_error(format!("eqResponse: sampleRate {} is not an audio rate", request.sample_rate));
    }
    let freqs = request.freqs_hz.unwrap_or_else(|| log_grid(20.0, 20000.0, 24));
    if freqs.iter().any(|f| !(f.is_finite() && *f > 0.0)) {
        return user_error("eqResponse: freqsHz must be positive");
    }
    let bands = request.bands.iter().map(band_spec).collect::<Result<Vec<BandSpec>>>()?;
    if bands.iter().any(|b| b.freq_hz >= request.sample_rate / 2.0) {
        return user_error("eqResponse: every band's freqHz must be below half the sampleRate");
    }
    let db = bands_db(&bands, &freqs, request.sample_rate)?;
    Ok(json!({"freqsHz": freqs, "db": db.iter().map(|v| round(*v, 2)).collect::<Vec<_>>()}))
}
