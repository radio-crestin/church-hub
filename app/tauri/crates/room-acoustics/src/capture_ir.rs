//! A capture's impulse response, from whichever form the manifest entry gives it in:
//! - `irPath`: a WAV of the impulse response (its first channel);
//! - `ir`: the impulse response's samples, with `sampleRate`;
//! - `recordingPath` or `recording` (samples, with `sampleRate`): what the mic recorded while the sweep played,
//!   deconvolved with the `sweep` it played (signals.rs `SweepSpec`, the measurement's own settings).
//!
//! `sampleRate` given beside a WAV overrides the file's.

use crate::signals::{deconvolve, SweepSpec};
use crate::util::{read_wav, user_error, Result};
use crate::value::{number, number_or};
use serde_json::Value;
use std::path::Path;

/// Shortest impulse response the analysis can read (its arrival and RT60 windows): 50 ms at 48 kHz.
const MIN_SAMPLES: usize = 2400;

pub fn capture_ir(entry: &Value) -> Result<(Vec<f64>, u32)> {
    let (samples, fs, recorded) = if let Some(path) = entry.get("irPath").and_then(Value::as_str) {
        let (ir, file_fs) = read_wav(Path::new(path))?;
        (ir, number_or(entry, "sampleRate", file_fs as f64), false)
    } else if let Some(ir) = entry.get("ir") {
        (samples_of(ir, "ir")?, required_rate(entry)?, false)
    } else if let Some(path) = entry.get("recordingPath").and_then(Value::as_str) {
        let (recording, file_fs) = read_wav(Path::new(path))?;
        (recording, number_or(entry, "sampleRate", file_fs as f64), true)
    } else if let Some(recording) = entry.get("recording") {
        (samples_of(recording, "recording")?, required_rate(entry)?, true)
    } else {
        return user_error(format!("capture {} has no irPath, ir, recordingPath or recording", describe(entry)));
    };
    if !(fs.is_finite() && (8000.0..=768_000.0).contains(&fs)) {
        return user_error(format!("capture {}: sampleRate {fs} is not an audio rate", describe(entry)));
    }
    let fs = fs as u32;
    let ir = if recorded {
        let spec = SweepSpec::from_config(entry.get("sweep").filter(|s| !s.is_null()), fs)?;
        deconvolve(&samples, &spec, fs, entry.get("irSeconds").and_then(number))
    } else {
        samples
    };
    if ir.len() < MIN_SAMPLES {
        return user_error(format!("capture {}: the impulse response is {} samples, too short to analyse", describe(entry), ir.len()));
    }
    Ok((ir, fs))
}

fn samples_of(value: &Value, key: &str) -> Result<Vec<f64>> {
    let Some(items) = value.as_array() else { return user_error(format!("{key} must be an array of samples")) };
    let samples: Vec<f64> = items.iter().filter_map(Value::as_f64).collect();
    if samples.len() != items.len() || samples.iter().any(|v| !v.is_finite()) {
        return user_error(format!("{key} must hold finite numbers only"));
    }
    Ok(samples)
}

fn required_rate(entry: &Value) -> Result<f64> {
    match entry.get("sampleRate").and_then(number) {
        Some(rate) => Ok(rate),
        None => user_error(format!("capture {}: samples need a sampleRate", describe(entry))),
    }
}

fn describe(entry: &Value) -> String {
    let id = |key: &str| entry.get(key).map_or("?".to_string(), |v| v.as_str().map_or_else(|| v.to_string(), str::to_string));
    format!("{} @ {}", id("speakerId"), id("micPositionId"))
}
