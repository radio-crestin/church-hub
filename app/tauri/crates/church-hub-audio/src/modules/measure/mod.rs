//! `measure.*`: room measurements on a sound card.
//! - `measure.sweep {device, output, input, path, sampleRate?, sweep?, timeoutMs?}`: plays room-acoustics'
//!   exponential sweep (`sweep`: f1, f2, durationS, levelDbfs, fadeS, silenceS; its defaults otherwise) on the
//!   device's `output` (1-based) while recording its `input` (1-based), and writes the recording as a mono WAV at
//!   `path`. Answers `{path, sampleRate, frames, peakDbfs, noiseFloorDbfs, noisePeakDbfs, droppedFrames,
//!   starvedFrames, sweep}` (the noise's RMS and peak read in the silence before the sweep) from its own thread
//!   once the sweep and the decay are in; `acoustics.analyze` deconvolves it
//!   (`recordingPath` with the same `sweep`). Only one sweep at a time. A bad `sweep` (over 0 dBFS, longer than a
//!   minute, under two octaves) is refused.
//! - `measure.stop`: stops the sweep playing, if any (its request answers `failed`); answers `{stopped}`. A sweep
//!   whose device's stream is lost stops the same way.
//!
//! The console's routing (only the speaker under test plays the sweep) is the server's: this only plays and
//! records.

mod capture;
mod sweep_node;

use crate::protocol::{args, Failure};
use crate::registry::{Ctx, Module};
use audio_io::{find_device_info, Feed, NodeId, StreamOptions, Tap, TapSource};
use capture::Capture;
use room_acoustics::signals::{stimulus, SweepSpec};
use serde::Deserialize;
use serde_json::Value;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};
use std::time::Duration;
use sweep_node::SweepNode;

/// Recorded past the stimulus: the sound card's way out and back in.
const ROUND_TRIP_S: f64 = 0.5;
const DEFAULT_TIMEOUT_MS: u64 = 60_000;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct SweepArgs {
    device: String,
    output: usize,
    input: usize,
    path: PathBuf,
    sample_rate: Option<u32>,
    sweep: Option<Value>,
    timeout_ms: Option<u64>,
}

struct Running {
    device: String,
    node: NodeId,
    done: Arc<AtomicBool>,
    /// Why the sweep was stopped before its end, for its worker to answer.
    stopped: Arc<OnceLock<&'static str>>,
}

#[derive(Default)]
pub struct Measure {
    running: Option<Running>,
}

impl Module for Measure {
    fn namespace(&self) -> &'static str {
        "measure"
    }

    fn handle(&mut self, action: &str, raw: Value, ctx: &mut Ctx) -> Result<Value, Failure> {
        match action {
            "sweep" => self.sweep(args(raw)?, ctx),
            "stop" => Ok(serde_json::json!({ "stopped": self.stop(ctx) })),
            _ => Err(Failure::unknown_action(&format!("measure.{action}"))),
        }
    }

    fn stream_lost(&mut self, device: &str, _reason: &str, _ctx: &mut Ctx) {
        // The node went with the stream: only the worker is left to stop.
        if let Some(running) = self.running.take_if(|r| r.device == device) {
            let _ = running
                .stopped
                .set("The sound card's stream was lost during the sweep");
        }
    }

    fn tick(&mut self, ctx: &mut Ctx) {
        self.remove_finished(ctx);
    }
}

impl Measure {
    /// Takes a finished sweep's node off its stream, so the next sweep can start.
    fn remove_finished(&mut self, ctx: &mut Ctx) {
        let Some(running) = self.running.take_if(|r| r.done.load(Ordering::SeqCst)) else {
            return;
        };
        if let Err(error) = ctx.engine.remove_node(&running.device, running.node) {
            crate::log!(Warning, "measure: {error}");
        }
    }

    /// Takes the playing sweep off its stream at once and has its worker answer that it was stopped.
    fn stop(&mut self, ctx: &mut Ctx) -> bool {
        self.remove_finished(ctx);
        let Some(running) = self.running.take() else {
            return false;
        };
        let _ = running.stopped.set("The sweep was stopped");
        if let Err(error) = ctx.engine.remove_node(&running.device, running.node) {
            crate::log!(Warning, "measure: {error}");
        }
        true
    }

    /// The output or input asked for, when the device's stream has no such channel (the practice card isn't
    /// listed, so its channels are known only once its stream runs).
    fn outside(&self, ctx: &Ctx, a: &SweepArgs) -> Option<Failure> {
        let info = &ctx.engine.stream(&a.device)?.info;
        if a.output > usize::from(info.output_channels) {
            return Some(Failure::bad_request(format!(
                "{} has outputs 1-{}",
                info.device_name, info.output_channels
            )));
        }
        if a.input > usize::from(info.input_channels) {
            return Some(Failure::bad_request(format!(
                "{} has inputs 1-{}",
                info.device_name, info.input_channels
            )));
        }
        None
    }

    fn sweep(&mut self, a: SweepArgs, ctx: &mut Ctx) -> Result<Value, Failure> {
        // A sweep asked for right after the last one answered, before the tick took its node off.
        self.remove_finished(ctx);
        if self.running.is_some() {
            return Err(Failure::bad_request("A sweep is already playing"));
        }
        if a.output == 0 || a.input == 0 {
            return Err(Failure::bad_request("Inputs and outputs count from 1"));
        }
        let sample_rate = match ctx.engine.stream(&a.device) {
            Some(stream) => stream.info.sample_rate,
            None => a
                .sample_rate
                .or_else(|| find_device_info(&a.device).and_then(|d| d.default_sample_rate))
                .unwrap_or(48_000),
        };
        let spec = SweepSpec::from_config(a.sweep.as_ref(), sample_rate)
            .map_err(|e| Failure::bad_request(e.to_string()))?;
        let played: Vec<f32> = stimulus(&spec, sample_rate)
            .iter()
            .map(|&v| v as f32)
            .collect();
        let frames = played.len() + (ROUND_TRIP_S * f64::from(sample_rate)) as usize;

        let (feed, mut writer) = Feed::new(vec![a.output - 1], played.len());
        writer.write(&played);
        writer.state.finished.store(true, Ordering::Relaxed);
        let (tap, reader) = Tap::new(vec![a.input - 1], TapSource::Input, frames);
        let options = StreamOptions {
            sample_rate: Some(sample_rate),
            input: true,
            output: true,
            ..StreamOptions::default()
        };
        let node = ctx
            .engine
            .add_node(&a.device, &options, Box::new(SweepNode { tap, feed }))
            .map_err(Failure::failed)?;
        if let Some(refused) = self.outside(ctx, &a) {
            ctx.engine
                .remove_node(&a.device, node)
                .map_err(Failure::failed)?;
            return Err(refused);
        }
        let done = Arc::new(AtomicBool::new(false));
        let stopped = Arc::new(OnceLock::new());
        self.running = Some(Running {
            device: a.device.clone(),
            node,
            done: done.clone(),
            stopped: stopped.clone(),
        });
        let seconds = frames as f64 / f64::from(sample_rate);
        let timeout = a
            .timeout_ms
            .unwrap_or(DEFAULT_TIMEOUT_MS.max((seconds * 2000.0) as u64));
        let responder = ctx.defer(Duration::from_millis(timeout));
        let capture = Capture {
            reader,
            feed: writer.state.clone(),
            frames,
            sample_rate,
            pre_silence: (room_acoustics::signals::PRE_SILENCE_S * f64::from(sample_rate)) as usize,
            path: a.path,
            sweep: serde_json::json!({
                "f1": spec.f1, "f2": spec.f2, "durationS": spec.duration_s,
                "levelDbfs": spec.level_dbfs, "fadeS": spec.fade_s, "silenceS": spec.silence_s,
            }),
            done,
            stopped,
        };
        std::thread::Builder::new()
            .name("measure.sweep".into())
            .spawn(move || capture.run(responder))
            .map_err(|e| Failure::failed(format!("No thread for measure.sweep: {e}")))?;
        Ok(Value::Null)
    }
}
