//! A sweep's worker: records the mic until the stimulus and the room's decay have played (plus the way back
//! through the sound card), then writes the recording as a mono WAV and says how loud it got.

use crate::protocol::Failure;
use crate::respond::Responder;
use audio_io::{FeedState, TapReader, WavWriter};
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};
use std::time::Duration;

pub struct Capture {
    pub reader: TapReader,
    pub feed: Arc<FeedState>,
    /// Frames to record: the stimulus plus the margin for the sound card's round trip.
    pub frames: usize,
    pub sample_rate: u32,
    /// Frames of silence before the sweep: the noise floor is read there.
    pub pre_silence: usize,
    pub path: PathBuf,
    pub sweep: Value,
    /// Set when the worker is done, for `tick` to take the node off the stream.
    pub done: Arc<AtomicBool>,
    /// Set (with why) when the sweep is stopped before its end: `measure.stop`, or its stream lost.
    pub stopped: Arc<OnceLock<&'static str>>,
}

impl Capture {
    pub fn run(mut self, responder: Responder) {
        let outcome = self.record(&responder);
        self.done.store(true, Ordering::SeqCst);
        if !responder.is_cancelled() {
            responder.reply(outcome);
        }
    }

    fn record(&mut self, responder: &Responder) -> Result<Value, Failure> {
        let mut samples = Vec::with_capacity(self.frames);
        while samples.len() < self.frames {
            if responder.is_cancelled() {
                return Err(Failure::failed("The sweep was stopped"));
            }
            if let Some(why) = self.stopped.get() {
                return Err(Failure::failed(*why));
            }
            std::thread::sleep(Duration::from_millis(20));
            self.reader.read_into(&mut samples);
        }
        samples.truncate(self.frames);
        let mut wav = WavWriter::create(&self.path, 1, self.sample_rate).map_err(|e| {
            Failure::failed(format!("Could not write {}: {e}", self.path.display()))
        })?;
        wav.write(&samples)
            .and_then(|_| wav.finish())
            .map_err(|e| {
                Failure::failed(format!("Could not write {}: {e}", self.path.display()))
            })?;
        let floor = &samples[..self.pre_silence.min(samples.len())];
        Ok(json!({
            "path": self.path,
            "sampleRate": self.sample_rate,
            "frames": samples.len(),
            "peakDbfs": db(peak(&samples)),
            "noiseFloorDbfs": db(rms(floor)),
            "noisePeakDbfs": db(peak(floor)),
            "droppedFrames": self.reader.dropped_frames(),
            "starvedFrames": self.feed.starved_frames.load(Ordering::Relaxed),
            "sweep": self.sweep,
        }))
    }
}

fn peak(samples: &[f32]) -> f32 {
    samples.iter().fold(0.0f32, |m, s| m.max(s.abs()))
}

fn rms(samples: &[f32]) -> f32 {
    if samples.is_empty() {
        return 0.0;
    }
    (samples.iter().map(|s| s * s).sum::<f32>() / samples.len() as f32).sqrt()
}

/// dBFS, rounded to 0.1; -200 for silence.
fn db(amplitude: f32) -> f64 {
    if amplitude <= 0.0 {
        return -200.0;
    }
    (20.0 * f64::from(amplitude).log10() * 10.0).round() / 10.0
}
