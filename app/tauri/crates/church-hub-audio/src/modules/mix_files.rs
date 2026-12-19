//! `acoustics.analyzeMix`'s files: room-acoustics' mix analysis reading each track with audio-io's WAV reader, which
//! takes a recording still being written and RF64 files (a long service), as one channel (a stereo file's average).

use audio_io::WavReader;
use room_acoustics::mix::{analyze_mix, Loaded};
use room_acoustics::{Result, UserError};
use serde_json::Value;
use std::path::Path;

/// Frames read at a time.
const CHUNK: usize = 1 << 15;

pub(super) fn load(path: &str, start_s: f64, duration_s: f64) -> Result<Loaded> {
    let mut reader = WavReader::open(Path::new(path))
        .map_err(|error| UserError(format!("Can't read {path}: {error}")))?;
    let rate = reader.sample_rate();
    let total = reader.frames();
    let wanted = (duration_s * rate as f64).round() as u64;
    // A negative start counts from the end: the last seconds of a recording still being written.
    let first = if start_s < 0.0 {
        total.saturating_sub((-start_s * rate as f64).round() as u64)
    } else {
        ((start_s * rate as f64).round() as u64).min(total)
    };
    reader.seek(first)?;
    let channels = reader.channels() as usize;
    let mut samples = Vec::with_capacity(wanted.min(total - first) as usize);
    let mut interleaved = Vec::with_capacity(CHUNK * channels);
    while (samples.len() as u64) < wanted {
        interleaved.clear();
        let want = CHUNK.min((wanted - samples.len() as u64) as usize);
        if reader.read(want, &mut interleaved)? == 0 {
            break;
        }
        samples.extend(
            interleaved
                .chunks_exact(channels)
                .map(|frame| frame.iter().sum::<f32>() / channels as f32),
        );
    }
    Ok(Loaded {
        samples,
        sample_rate: rate,
        start_s: first as f64 / rate as f64,
    })
}

pub fn analyze(args: &Value) -> Result<Value> {
    analyze_mix(args, &load)
}
