//! `analyzeAudio`: a recording's numbers (a port of scripts/audio_analyzer.py, same JSON): spectrum peaks, RMS
//! over time, feedback, clipping, noise floor, stereo phase and crest factor. The plots it drew are left to the UI.
//!
//! Request: `{path}` (a WAV) or `{channels: [[samples]], sampleRate}`, with `analysis` (one of ANALYSES, default
//! "full") and `channel` (0-based: that channel alone, when the audio has it).

pub mod analysis;

use crate::util::{user_error, Result};
use analysis::Audio;
use serde_json::Value;
use std::path::Path;

pub const ANALYSES: [&str; 8] = ["fft", "rms", "feedback", "clipping", "phase", "noise_floor", "crest_factor", "full"];

/// Fewest frames the analyses read (the spectrum's peak finding wants a few bins).
const MIN_FRAMES: usize = 64;

pub fn run_analyze_audio(request: &Value) -> Result<Value> {
    let kind = request.get("analysis").and_then(Value::as_str).unwrap_or("full");
    if !ANALYSES.contains(&kind) {
        return user_error(format!("analysis must be one of {}, not {kind:?}", ANALYSES.join(", ")));
    }
    let channel = request.get("channel").and_then(Value::as_u64).map(|c| c as usize);
    let audio = match request.get("path").and_then(Value::as_str) {
        Some(path) => load_audio(Path::new(path), channel)?,
        None => audio_of(request, channel)?,
    };
    if audio.frames() < MIN_FRAMES || audio.sample_rate == 0 {
        return user_error(format!("the audio is too short to analyse: {} frames", audio.frames()));
    }
    Ok(match kind {
        "full" => analysis::full_analysis(&audio),
        "fft" => analysis::analyze_fft(&audio),
        "rms" => analysis::analyze_rms(&audio),
        "feedback" => analysis::detect_feedback(&audio),
        "clipping" => analysis::detect_clipping(&audio),
        "phase" => analysis::measure_phase_correlation(&audio),
        "noise_floor" => analysis::measure_noise_floor(&audio),
        _ => analysis::measure_crest_factor(&audio),
    })
}

/// Every channel of a WAV, -1..1; one channel with `channel` (0-based) when the file has it.
pub fn load_audio(path: &Path, channel: Option<usize>) -> Result<Audio> {
    if !path.exists() {
        return user_error(format!("File not found: {}", path.display()));
    }
    let mut reader = hound::WavReader::open(path)?;
    let spec = reader.spec();
    let interleaved: Vec<f64> = match spec.sample_format {
        hound::SampleFormat::Float => reader.samples::<f32>().map(|s| s.map(f64::from)).collect::<std::result::Result<_, _>>()?,
        hound::SampleFormat::Int => {
            let scale = 2f64.powi(spec.bits_per_sample as i32 - 1);
            reader.samples::<i32>().map(|s| s.map(|v| v as f64 / scale)).collect::<std::result::Result<_, _>>()?
        }
    };
    let width = usize::from(spec.channels.max(1));
    let channels = (0..width).map(|c| interleaved.iter().skip(c).step_by(width).copied().collect()).collect();
    Ok(pick(Audio { channels, sample_rate: spec.sample_rate }, channel))
}

fn audio_of(request: &Value, channel: Option<usize>) -> Result<Audio> {
    let Some(rate) = request.get("sampleRate").and_then(Value::as_u64) else { return user_error("sampleRate is required with channels") };
    let Some(given) = request.get("channels").and_then(Value::as_array).filter(|c| !c.is_empty()) else {
        return user_error("give a WAV path or channels: [[samples], ...]");
    };
    let mut channels = Vec::with_capacity(given.len());
    for samples in given {
        let samples = samples.as_array().map(|a| a.iter().filter_map(Value::as_f64).collect::<Vec<f64>>());
        match samples {
            Some(s) if s.iter().all(|v| v.is_finite()) => channels.push(s),
            _ => return user_error("each channel must be an array of finite numbers"),
        }
    }
    if channels.iter().any(|c| c.len() != channels[0].len()) {
        return user_error("every channel must have the same number of samples");
    }
    Ok(pick(Audio { channels, sample_rate: rate as u32 }, channel))
}

fn pick(mut audio: Audio, channel: Option<usize>) -> Audio {
    if let Some(ch) = channel.filter(|ch| *ch < audio.channels.len()) {
        audio.channels = vec![audio.channels.swap_remove(ch)];
    }
    audio
}
