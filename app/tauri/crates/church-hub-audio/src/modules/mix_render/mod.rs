//! `acoustics.render {path, startS, durationS, out, format, ops}` → `{out, frames, sampleRate}`: a window of a WAV
//! (as one channel, a stereo file's average, like `mix_files`) through `ops` in order, written as a mono WAV at the
//! source's rate to `out` (16-bit PCM or 32-bit float). With no ops it cuts the clip. Run on the acoustics workers,
//! never on an audio callback: the simulated after of a mix change (the server's `audio_simulate`) and a clip to hear.

mod gate;
mod ops;
#[cfg(test)]
mod tests;
mod wav_out;

use super::mix_files::load;
use ops::Op;
use room_acoustics::{Result, UserError};
use serde::Deserialize;
use serde_json::{json, Value};
use wav_out::{write_wav, Format};

/// The longest window rendered at once.
const MAX_SECONDS: f64 = 600.0;
/// Samples processed between two checks that somebody still waits for the answer.
const CHUNK: usize = 1 << 16;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Request {
    path: String,
    start_s: f64,
    duration_s: f64,
    out: String,
    format: Format,
    ops: Vec<Op>,
}

pub fn render(args: &Value) -> Result<Value> {
    let request = Request::deserialize(args)
        .map_err(|error| UserError(format!("A render request: {error}")))?;
    if !(request.duration_s > 0.0 && request.duration_s <= MAX_SECONDS) {
        return Err(UserError(format!("durationS is over 0 and at most {MAX_SECONDS} s")).into());
    }
    let loaded = load(&request.path, request.start_s, request.duration_s)?;
    let rate = loaded.sample_rate as f32;
    let mut samples = loaded.samples;
    for op in &request.ops {
        let mut processor = op.processor(rate)?;
        for chunk in samples.chunks_mut(CHUNK) {
            room_acoustics::util::cancelled()?;
            chunk.iter_mut().for_each(|x| *x = processor(*x));
        }
    }
    write_wav(&request.out, &samples, loaded.sample_rate, request.format)
        .map_err(|error| UserError(format!("Can't write {}: {error}", request.out)))?;
    Ok(json!({ "out": request.out, "frames": samples.len(), "sampleRate": loaded.sample_rate }))
}
