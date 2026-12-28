//! `listen.*`: hearing the console's solo loop (its Phones out cabled back into two of its inputs) on the USB
//! channels that carry it, while the server solos a strip. A listen taps those channels and measures them on a
//! worker thread; nothing is kept on disk.
//! - `listen.start {deviceId, channels, sampleRate?}`: `channels` are the device's input channels, 1-based (the USB
//!   sends carrying the loop). Returns `{id, sampleRate}`.
//! - `listen.stop {id}`: stops it and returns what it heard: `{seconds, droppedFrames, channels: [{peakDbfs, rmsDbfs,
//!   crestDb, noiseFloorDbfs, bands}], stereo?: {correlation, balanceDb}}`.
//! - `listen.list`: the listens running.

mod measure;

use crate::protocol::{args, Failure};
use crate::registry::{Ctx, Module};
use audio_io::{NodeId, StreamOptions, Tap, TapSource};
use measure::Measure;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::Duration;

/// A listen reads its ring this often; the ring holds two seconds, so a slow wake never drops.
const READ_EVERY: Duration = Duration::from_millis(20);
const RING_SECONDS: usize = 2;
/// A listen nobody stopped (the server went away mid-listen) ends by itself.
const MAX_SECONDS: u64 = 120;
/// How long a stop may take to read the last frames and answer.
const STOP_TIMEOUT: Duration = Duration::from_secs(5);

struct Running {
    device: String,
    node: NodeId,
    stop: Arc<AtomicBool>,
    worker: JoinHandle<(Measure, u64)>,
}

#[derive(Default)]
pub struct Listen {
    running: BTreeMap<u64, Running>,
    next_id: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct StartArgs {
    device_id: String,
    channels: Vec<usize>,
    #[serde(default)]
    sample_rate: Option<u32>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct StopArgs {
    id: u64,
}

impl Listen {
    fn start(&mut self, a: StartArgs, ctx: &mut Ctx) -> Result<Value, Failure> {
        if a.channels.is_empty() || a.channels.len() > 2 || a.channels.contains(&0) {
            return Err(Failure::bad_request(
                "`channels` are the loop's 1 or 2 input channels, 1-based",
            ));
        }
        let options = StreamOptions {
            sample_rate: a.sample_rate,
            input: true,
            output: false,
            ..Default::default()
        };
        // The stream may already run (a recording on the same card): its rate is the one that counts.
        let rate_now = ctx.engine.rate(&a.device_id);
        let rate = rate_now.or(a.sample_rate).unwrap_or(48_000);
        let indexes: Vec<usize> = a.channels.iter().map(|c| c - 1).collect();
        let (tap, mut reader) = Tap::new(indexes, TapSource::Input, rate as usize * RING_SECONDS);
        let node = ctx
            .engine
            .add_node(&a.device_id, &options, Box::new(tap))
            .map_err(Failure::failed)?;
        let stream = ctx.engine.stream_of(&a.device_id, node);
        let stream = stream.expect("opened by add_node");
        let sample_rate = stream.info.sample_rate;
        let inputs = stream.info.input_channels as usize;
        if let Some(beyond) = a.channels.iter().find(|c| **c > inputs) {
            let _ = ctx.engine.remove_node(&a.device_id, node);
            return Err(Failure::failed(format!(
                "{} has {inputs} inputs: channel {beyond} isn't one of them",
                a.device_id
            )));
        }
        let stop = Arc::new(AtomicBool::new(false));
        let stopping = stop.clone();
        let width = a.channels.len();
        let worker = std::thread::Builder::new()
            .name("listen".into())
            .spawn(move || {
                let mut measure = Measure::new(width, sample_rate);
                let mut buffer = Vec::with_capacity(sample_rate as usize * width / 10);
                let until = std::time::Instant::now() + Duration::from_secs(MAX_SECONDS);
                while !stopping.load(Ordering::Relaxed) && std::time::Instant::now() < until {
                    std::thread::sleep(READ_EVERY);
                    buffer.clear();
                    reader.read_into(&mut buffer);
                    measure.feed(&buffer);
                }
                buffer.clear();
                reader.read_into(&mut buffer);
                measure.feed(&buffer);
                (measure, reader.dropped_frames())
            })
            .map_err(|e| Failure::failed(format!("No listen thread: {e}")))?;
        self.next_id += 1;
        let id = self.next_id;
        self.running.insert(
            id,
            Running {
                device: a.device_id,
                node,
                stop,
                worker,
            },
        );
        Ok(json!({ "id": id, "sampleRate": sample_rate }))
    }

    /// Answers once the worker has read the last frames (up to READ_EVERY later): deferred, so other requests
    /// don't wait on it.
    fn stop(&mut self, id: u64, ctx: &mut Ctx) -> Result<Value, Failure> {
        let run = self
            .running
            .remove(&id)
            .ok_or_else(|| Failure::failed(format!("No listen {id}")))?;
        // The stream may be gone already (stream_lost): its node went with it.
        let _ = ctx.engine.remove_node(&run.device, run.node);
        run.stop.store(true, Ordering::Relaxed);
        let responder = ctx.defer(STOP_TIMEOUT);
        let worker = run.worker;
        std::thread::Builder::new()
            .name("listen-stop".into())
            .spawn(move || {
                let outcome = worker
                    .join()
                    .map_err(|_| Failure::failed("The listen thread failed"))
                    .map(|(measure, dropped)| {
                        let mut heard =
                            serde_json::to_value(measure.levels()).expect("levels are JSON");
                        heard["droppedFrames"] = json!(dropped);
                        heard
                    });
                responder.reply(outcome);
            })
            .map_err(|e| Failure::failed(format!("No listen thread: {e}")))?;
        Ok(Value::Null)
    }
}

impl Module for Listen {
    fn namespace(&self) -> &'static str {
        "listen"
    }

    fn handle(&mut self, action: &str, raw: Value, ctx: &mut Ctx) -> Result<Value, Failure> {
        match action {
            "start" => self.start(args(raw)?, ctx),
            "stop" => {
                let StopArgs { id } = args(raw)?;
                self.stop(id, ctx)
            }
            "list" => Ok(json!({
                "listens": self.running.iter().map(|(id, r)| json!({ "id": id, "deviceId": r.device })).collect::<Vec<_>>(),
            })),
            _ => Err(Failure::unknown_action(&format!("listen.{action}"))),
        }
    }

    fn stream_lost(&mut self, device: &str, _reason: &str, ctx: &mut Ctx) {
        let its = self.running.values().filter(|r| r.device == device);
        for run in its.filter(|r| !ctx.engine.runs(device, r.node)) {
            run.stop.store(true, Ordering::Relaxed);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::engine::Engine;
    use crate::out::capture::Lines;

    /// The deferred answer to request `id`, once it is written.
    fn answer(lines: &Lines, id: u64) -> Value {
        let until = std::time::Instant::now() + Duration::from_secs(3);
        loop {
            if let Some(line) = lines.take().into_iter().find(|l| l["id"] == json!(id)) {
                return line;
            }
            assert!(std::time::Instant::now() < until, "no answer to {id}");
            std::thread::sleep(Duration::from_millis(10));
        }
    }

    #[test]
    fn a_listen_on_the_null_device_hears_silence_and_closes_its_stream() {
        let (mut engine, lines) = (Engine::default(), Lines::default());
        let out = lines.out();
        let mut listen = Listen::default();
        let mut ctx = Ctx::for_request(&mut engine, &out, json!(1));
        let started = listen
            .handle(
                "start",
                json!({ "deviceId": "null", "channels": [1, 2] }),
                &mut ctx,
            )
            .unwrap();
        std::thread::sleep(Duration::from_millis(150));
        let mut ctx = Ctx::for_request(&mut engine, &out, json!(2));
        let now = listen
            .handle("stop", json!({ "id": started["id"] }), &mut ctx)
            .unwrap();
        assert_eq!(now, Value::Null);
        let deferred = ctx.take_deferred();
        assert!(deferred.is_some());
        let heard = &answer(&lines, 2)["result"];
        assert_eq!(heard["channels"].as_array().unwrap().len(), 2);
        assert_eq!(
            heard["channels"][0]["peakDbfs"],
            json!(f64::from(measure::FLOOR_DB))
        );
        assert!(heard["stereo"].is_object());
        assert!(engine.is_idle());
        let mut ctx = Ctx::for_request(&mut engine, &out, json!(3));
        assert!(listen
            .handle("stop", json!({ "id": started["id"] }), &mut ctx)
            .is_err());
    }

    #[test]
    fn refuses_channels_it_cannot_tap() {
        let (mut engine, lines) = (Engine::default(), Lines::default());
        let out = lines.out();
        let mut listen = Listen::default();
        let mut ctx = Ctx::for_request(&mut engine, &out, json!(1));
        let none = listen.handle(
            "start",
            json!({ "deviceId": "null", "channels": [] }),
            &mut ctx,
        );
        assert_eq!(none.unwrap_err().code, "bad_request");
        let beyond = listen.handle(
            "start",
            json!({ "deviceId": "null", "channels": [99] }),
            &mut ctx,
        );
        assert!(beyond.unwrap_err().message.contains("inputs"));
        assert!(ctx.engine.is_idle());
    }
}
