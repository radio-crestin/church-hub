//! `record.*`: multitrack recording, each chosen input of a device into its own mono 24-bit WAV. The audio thread only
//! copies into a tap; a drain thread moves it into a backlog in memory (`drain`), and a disk thread writes and syncs
//! the files from there (`disk`), so a slow disk never costs a frame until it is a minute behind. Any frame lost is
//! counted (`droppedFrames`) in the status, the levels, the end and the stop.
//! - `record.start {id, deviceId, tracks: [{input, path}], sampleRate?, bufferFrames?, append?, levelsMs?}`: opens
//!   the device (or joins its open stream) and starts writing; `input` is 0-based; `append` continues files a
//!   pause or a crash left, each cut to the shortest so the tracks stay in step. → `{sampleRate, deviceName}`
//! - `record.pause {id, paused}`: paused, the inputs are still metered but nothing is written, so the files leave
//!   the paused stretch out. → `{frames}`
//! - `record.stop {id}`: drains, writes the backlog, finishes the files. → `{frames, droppedFrames}`
//! - `record.status`: every recording running, with its frames dropped and the frames waiting for the disk.
//!   → `{recordings: [{id, deviceId, tracks, sampleRate, frames, paused, droppedFrames, backlogFrames}]}`
//!
//! Events: `record.levels {id, peaks, frames, droppedFrames}` (each track's peak in dBFS since the last one, every `levelsMs`,
//! 100 by default, 0 for none) and `record.ended {id, error?, reason?, frames, droppedFrames}` when one ends without being asked
//! (a file that can't be written, the device gone).

mod disk;
mod drain;

use crate::protocol::{args, Failure};
use crate::registry::{Ctx, Module};
use audio_io::{NodeId, StreamInfo, StreamOptions, Tap, TapCounters, TapSource, WavWriter};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc;
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::Duration;

/// How much the tap holds while the drain is kept off the CPU: two seconds.
const TAP_SECONDS: usize = 2;
/// How far the disk may fall behind before frames are dropped: a minute (32 tracks at 48 kHz: 370 MB, held only
/// while the disk is that far behind).
const BACKLOG_SECONDS: u64 = 60;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Track {
    input: usize,
    path: PathBuf,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct StartArgs {
    id: String,
    device_id: String,
    tracks: Vec<Track>,
    sample_rate: Option<u32>,
    buffer_frames: Option<u32>,
    #[serde(default)]
    append: bool,
    levels_ms: Option<u64>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct IdArgs {
    id: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct PauseArgs {
    id: String,
    paused: bool,
}

/// What the drain, the disk thread and the module share.
#[derive(Default)]
struct Shared {
    stop: AtomicBool,
    paused: AtomicBool,
    /// Frames recorded (handed to the disk): the recording's length.
    frames: AtomicU64,
    /// Frames handed to the disk and not written yet.
    backlog: AtomicU64,
    /// Frames dropped because the backlog was full.
    backlog_dropped: AtomicU64,
    /// The disk thread failed: the recording ends.
    done: AtomicBool,
}

struct Session {
    device: String,
    node: NodeId,
    tracks: usize,
    sample_rate: u32,
    shared: Arc<Shared>,
    drain: Option<JoinHandle<()>>,
    disk: Option<JoinHandle<Result<u64, String>>>,
    tap: TapCounters,
}

impl Session {
    /// Frames lost so far: the tap's (the drain kept off the CPU) and the backlog's (the disk a minute behind).
    fn dropped_frames(&self) -> u64 {
        self.tap.dropped_frames() + self.shared.backlog_dropped.load(Ordering::Relaxed)
    }

    /// Stops the drain, waits for the disk to write what it sent: the frames written, or why it failed.
    fn finish(&mut self) -> Result<u64, String> {
        self.shared.stop.store(true, Ordering::Relaxed);
        if let Some(drain) = self.drain.take() {
            if drain.join().is_err() {
                crate::log!(Error, "a recording's drain panicked");
            }
        }
        match self.disk.take().map(|t| t.join()) {
            Some(Ok(result)) => result,
            Some(Err(_)) => Err("the recording's writer stopped unexpectedly".into()),
            None => Ok(self.shared.frames.load(Ordering::Relaxed)),
        }
    }
}

#[derive(Default)]
pub struct Record {
    sessions: BTreeMap<String, Session>,
}

impl Module for Record {
    fn namespace(&self) -> &'static str {
        "record"
    }

    fn handle(&mut self, action: &str, raw: Value, ctx: &mut Ctx) -> Result<Value, Failure> {
        match action {
            "start" => self.start(args(raw)?, ctx),
            "pause" => {
                let PauseArgs { id, paused } = args(raw)?;
                let session = self.session(&id)?;
                session.shared.paused.store(paused, Ordering::Relaxed);
                Ok(json!({ "frames": session.shared.frames.load(Ordering::Relaxed) }))
            }
            "stop" => {
                let IdArgs { id } = args(raw)?;
                let mut session = self
                    .sessions
                    .remove(&id)
                    .ok_or_else(|| Failure::failed(format!("No recording {id} running")))?;
                let _ = ctx.engine.remove_node(&session.device, session.node);
                let frames = session.finish().map_err(Failure::failed)?;
                let dropped = session.dropped_frames();
                if dropped > 0 {
                    crate::log!(
                        Warning,
                        "recording {id} stopped: {frames} frames, {dropped} dropped"
                    );
                } else {
                    crate::log!(Info, "recording {id} stopped: {frames} frames");
                }
                Ok(json!({ "frames": frames, "droppedFrames": dropped }))
            }
            "status" => Ok(
                json!({ "recordings": self.sessions.iter().map(|(id, s)| json!({
                "id": id,
                "deviceId": s.device,
                "tracks": s.tracks,
                "sampleRate": s.sample_rate,
                "frames": s.shared.frames.load(Ordering::Relaxed),
                "paused": s.shared.paused.load(Ordering::Relaxed),
                "droppedFrames": s.dropped_frames(),
                "backlogFrames": s.shared.backlog.load(Ordering::Relaxed),
            })).collect::<Vec<_>>() }),
            ),
            _ => Err(Failure::unknown_action(&format!("record.{action}"))),
        }
    }

    fn stream_lost(&mut self, device: &str, ctx: &mut Ctx) {
        let lost: Vec<String> = self
            .sessions
            .iter()
            .filter(|(_, s)| s.device == device)
            .map(|(id, _)| id.clone())
            .collect();
        for id in lost {
            let mut session = self.sessions.remove(&id).expect("listed above");
            let frames = session
                .finish()
                .unwrap_or_else(|_| session.shared.frames.load(Ordering::Relaxed));
            ctx.out.event(
                "record.ended",
                json!({ "id": id, "reason": "deviceLost", "frames": frames, "droppedFrames": session.dropped_frames() }),
            );
        }
    }

    fn tick(&mut self, ctx: &mut Ctx) {
        let ended: Vec<String> = self
            .sessions
            .iter()
            .filter(|(_, s)| s.shared.done.load(Ordering::Relaxed))
            .map(|(id, _)| id.clone())
            .collect();
        for id in ended {
            let mut session = self.sessions.remove(&id).expect("listed above");
            let _ = ctx.engine.remove_node(&session.device, session.node);
            let result = session.finish();
            let frames = session.shared.frames.load(Ordering::Relaxed);
            let error = result.err().unwrap_or_else(|| "the recording ended".into());
            crate::log!(Error, "recording {id} ended: {error}");
            ctx.out.event(
                "record.ended",
                json!({ "id": id, "error": error, "frames": frames, "droppedFrames": session.dropped_frames() }),
            );
        }
    }
}

impl Record {
    fn session(&self, id: &str) -> Result<&Session, Failure> {
        self.sessions
            .get(id)
            .ok_or_else(|| Failure::failed(format!("No recording {id} running")))
    }

    fn start(&mut self, a: StartArgs, ctx: &mut Ctx) -> Result<Value, Failure> {
        if self.sessions.contains_key(&a.id) {
            return Err(Failure::failed(format!(
                "Recording {} is already running",
                a.id
            )));
        }
        if a.tracks.is_empty() {
            return Err(Failure::bad_request("A recording needs at least one track"));
        }
        let mut options = StreamOptions {
            sample_rate: a.sample_rate,
            output: false,
            ..StreamOptions::default()
        };
        if let Some(frames) = a.buffer_frames {
            options.buffer_frames = frames;
        }
        let inputs: Vec<usize> = a.tracks.iter().map(|t| t.input).collect();
        // A stream already open is checked before anything is taken; one opened here, once it runs.
        let open = ctx.engine.stream(&a.device_id).map(|s| s.info.clone());
        if let Some(info) = &open {
            fits(info, a.sample_rate, &inputs).map_err(Failure::failed)?;
        }
        let rate = open
            .as_ref()
            .map_or(a.sample_rate.unwrap_or(48_000), |info| info.sample_rate);
        let (tap, reader) = Tap::new(
            inputs.clone(),
            TapSource::Input,
            rate as usize * TAP_SECONDS,
        );
        let node = ctx
            .engine
            .add_node(&a.device_id, &options, Box::new(tap))
            .map_err(Failure::failed)?;
        let info = ctx
            .engine
            .stream(&a.device_id)
            .expect("opened above")
            .info
            .clone();
        let refuse = |engine: &mut crate::engine::Engine, why: String| {
            let _ = engine.remove_node(&a.device_id, node);
            Err(Failure::failed(why))
        };
        if let Err(why) = fits(&info, a.sample_rate, &inputs) {
            return refuse(ctx.engine, why);
        }
        let mut writers = Vec::with_capacity(a.tracks.len());
        for track in &a.tracks {
            if let Some(dir) = track.path.parent() {
                let _ = std::fs::create_dir_all(dir);
            }
            let opened = if a.append && track.path.exists() {
                WavWriter::append(&track.path)
            } else {
                WavWriter::create(&track.path, 1, info.sample_rate)
            };
            match opened {
                Ok(writer) if writer.sample_rate() == info.sample_rate => writers.push(writer),
                Ok(_) => {
                    return refuse(
                        ctx.engine,
                        format!("{} was recorded at another rate", track.path.display()),
                    )
                }
                Err(e) => return refuse(ctx.engine, format!("{}: {e}", track.path.display())),
            }
        }
        // Appended after a crash, the tracks may stop at different frames: all go on from the shortest.
        let frames = writers.iter().map(|w| w.frames()).min().unwrap_or(0);
        for (writer, track) in writers.iter_mut().zip(&a.tracks) {
            if writer.frames() > frames {
                crate::log!(
                    Warning,
                    "{}: cut from {} to {frames} frames, in step with the shortest track",
                    track.path.display(),
                    writer.frames()
                );
                if let Err(e) = writer.truncate(frames) {
                    return refuse(ctx.engine, format!("{}: {e}", track.path.display()));
                }
            }
        }
        let shared = Arc::new(Shared::default());
        shared.frames.store(frames, Ordering::Relaxed);
        let tap = reader.counters();
        let rate = info.sample_rate as u64;
        let (to_disk, backlog) = mpsc::channel();
        let disk = disk::Disk {
            backlog,
            writers,
            batch_frames: rate as usize,
            shared: shared.clone(),
        };
        let drain = drain::Drain {
            id: a.id.clone(),
            reader,
            disk: to_disk,
            backlog_limit: rate * BACKLOG_SECONDS,
            shared: shared.clone(),
            out: ctx.out.clone(),
            levels_every: Duration::from_millis(a.levels_ms.unwrap_or(100)),
            sample_rate: info.sample_rate,
        };
        let spawn = |name: String| std::thread::Builder::new().name(name);
        let disk = spawn(format!("record-disk-{}", a.id))
            .spawn(move || disk.run())
            .map_err(|e| Failure::failed(e.to_string()));
        let drain = disk.and_then(|disk| {
            spawn(format!("record-{}", a.id))
                .spawn(move || drain.run())
                .map(|drain| (drain, disk))
                .map_err(|e| Failure::failed(e.to_string()))
        });
        let (drain, disk) = match drain {
            Ok(threads) => threads,
            Err(failure) => {
                let _ = ctx.engine.remove_node(&a.device_id, node);
                return Err(failure);
            }
        };
        crate::log!(
            Info,
            "recording {} on {}: {} tracks at {} Hz",
            a.id,
            info.device_name,
            a.tracks.len(),
            info.sample_rate
        );
        self.sessions.insert(
            a.id.clone(),
            Session {
                device: a.device_id.clone(),
                node,
                tracks: a.tracks.len(),
                sample_rate: info.sample_rate,
                shared,
                drain: Some(drain),
                disk: Some(disk),
                tap,
            },
        );
        Ok(json!({ "sampleRate": info.sample_rate, "deviceName": info.device_name }))
    }
}

/// Whether a stream running as `info` can record `inputs` at `rate` (None: any).
fn fits(info: &StreamInfo, rate: Option<u32>, inputs: &[usize]) -> Result<(), String> {
    if let Some(rate) = rate.filter(|r| *r != info.sample_rate) {
        return Err(format!(
            "{} already runs at {} Hz, not {rate} Hz",
            info.device_name, info.sample_rate
        ));
    }
    if let Some(max) = inputs
        .iter()
        .max()
        .filter(|m| **m >= info.input_channels as usize)
    {
        return Err(format!(
            "{} has {} inputs: there is no input {}",
            info.device_name,
            info.input_channels,
            max + 1
        ));
    }
    Ok(())
}

#[cfg(test)]
mod tests;
