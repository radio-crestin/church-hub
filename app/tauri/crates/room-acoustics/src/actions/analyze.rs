use super::object;
use crate::analyze::run_analyze;
use crate::util::{write_json, Result};
use serde_json::Value;
use std::path::Path;

/// `analyze {captures, room?, options?, micCalibrationFile?, micCalibration?, outDir?}`: measured captures into
/// results. Each capture is {speakerId, micPositionId} with its impulse response (capture_ir.rs: a WAV path, the
/// samples, or a sweep recording to deconvolve) and what the measurement recorded (synchronized, arrivalMs, chain,
/// levelOffsetDb, irSnrDb, latencyCompensated). With `outDir`, the results are written there as results.json too.
/// Response: {version, createdAt, sampleRate, smoothing, options, calibration, primaryMicPositionId, room,
/// speakers (per speaker: average response, eq, levelDb, arrival, polarity, rt60, problems and suggestions {peq,
/// delayMs, invertPolarity, gainDb}), alignment, placement, problems, summary}.
pub fn analyze(request: &Value) -> Result<Value> {
    let request = object(request, "analyze")?;
    let results = run_analyze(request)?;
    if let Some(dir) = request.get("outDir").and_then(Value::as_str).filter(|d| !d.is_empty()) {
        std::fs::create_dir_all(dir)?;
        write_json(&Path::new(dir).join("results.json"), &results)?;
    }
    Ok(results)
}
