//! `record.*`: multitrack recording, each chosen input of a device into its own mono 24-bit WAV. The audio thread only
//! copies into a tap; a drain thread moves it into a backlog in memory (`drain`), and a disk thread writes and syncs
//! the files from there (`disk`), so a slow disk never costs a frame until it is a minute behind. Any frame lost is
//! counted (`droppedFrames`) in the status, the levels, the end and the stop.
//! - `record.start {id, deviceId, tracks: [{input, path}], sampleRate?, bufferFrames?, append?, levelsMs?}`: opens
//!   the device (or joins its open stream) and starts writing; `input` is 0-based; `append` continues files a
//!   pause or a crash left, each cut to the shortest so the tracks stay in step. → `{sampleRate, deviceName}`
//! - `record.pause {id, paused}`: paused, the inputs are still metered but nothing is written, so the files leave
//!   the paused stretch out. → `{frames}`
//! - `record.stop {id}`: closes its node (the stream with its last one), drains, writes the backlog, and answers once
//!   every track reads to its last frame, within `STOP_TIMEOUT` (else `timeout`); the disk sync goes on in the
//!   background, so a busy disk never holds up the stop or the requests after it. → `{frames, droppedFrames}`
//! - `record.status`: every recording running, with its frames dropped and the frames waiting for the disk.
//!   → `{recordings: [{id, deviceId, tracks, sampleRate, frames, paused, droppedFrames, backlogFrames}]}`
//! - `record.testStall {id, drainMs?, syncMs?}`: test servers only (CHURCH_HUB_TEST_MIXING_HOOKS=true): once
//!   stopped, the drain stalls before its last frames (`drainMs`: a stop that can't answer) or the disk thread before
//!   the disk sync (`syncMs`), as a disk that doesn't answer.
//!
//! Events: `record.levels {id, peaks, frames, droppedFrames}` (each track's peak in dBFS since the last one, every
//! `levelsMs`, 100 by default, 0 for none), `record.ended {id, error?, reason?, frames, droppedFrames}` when one ends
//! without being asked (a file that can't be written, the device gone), and `record.finished {id, frames, error?}`
//! once a recording's files are on the disk and closed (or why they couldn't be).

mod disk;
mod drain;

use crate::protocol::{args, Failure};
use crate::registry::{Ctx, Module};
use audio_io::{NodeId, StreamInfo, StreamOptions, Syncer, Tap, TapCounters, TapSource, WavWriter};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{self, Receiver};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::Duration;

/// How much the tap holds while the drain is kept off the CPU: two seconds.
const TAP_SECONDS: usize = 2;
/// How far the disk may fall behind before frames are dropped: a minute (32 tracks at 48 kHz: 370 MB, held only
/// while the disk is that far behind).
const BACKLOG_SECONDS: u64 = 60;
/// How long a stop may take to drain, write the backlog and bring the headers up to date before it answers `timeout`.
const STOP_TIMEOUT: Duration = Duration::from_secs(5);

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
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct StallArgs {
    id: String,
    #[serde(default)]
    drain_ms: u64,
    #[serde(default)]
    sync_ms: u64,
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
    /// Test servers only (`record.testStall`): ms the drain stalls before its last frames, and the disk before the
    /// sync.
    stall_drain_ms: AtomicU64,
    stall_sync_ms: AtomicU64,
}

/// Test servers only: sleeps the stall `record.testStall` set, once.
fn stall(ms: &AtomicU64) {
    let ms = ms.swap(0, Ordering::Relaxed);
    if ms > 0 {
        std::thread::sleep(Duration::from_millis(ms));
    }
}

/// A recording's two threads: the drain, and the disk that writes what it sends.
struct Threads {
    drain: JoinHandle<()>,
    disk: JoinHandle<Result<u64, String>>,
}

impl Threads {
    fn is_finished(&self) -> bool {
        self.drain.is_finished() && self.disk.is_finished()
    }

    /// Waits for both: the frames on disk, or why not.
    fn join(self) -> Result<u64, String> {
        if self.drain.join().is_err() {
            crate::log!(Error, "a recording's drain panicked");
        }
        self.disk
            .join()
            .unwrap_or_else(|_| Err("the recording's writer stopped unexpectedly".into()))
    }
}

struct Session {
    device: String,
    node: NodeId,
    tracks: usize,
    sample_rate: u32,
    shared: Arc<Shared>,
    threads: Threads,
    /// The disk's frames once every track reads to its end (or why not), before the disk sync.
    readable: Receiver<Result<u64, String>>,
    tap: TapCounters,
}

impl Session {
    /// Frames lost so far: the tap's (the drain kept off the CPU) and the backlog's (the disk a minute behind).
    fn dropped_frames(&self) -> u64 {
        dropped_frames(&self.tap, &self.shared)
    }
}

fn dropped_frames(tap: &TapCounters, shared: &Shared) -> u64 {
    tap.dropped_frames() + shared.backlog_dropped.load(Ordering::Relaxed)
}

#[derive(Default)]
pub struct Record {
    sessions: BTreeMap<String, Session>,
    /// Recordings told to stop, writing and syncing their files in the background.
    finishing: Vec<Threads>,
}

/// The process is exiting (stdin closed): every recording stops and closes its files before it goes.
impl Drop for Record {
    fn drop(&mut self) {
        for session in self.sessions.values() {
            session.shared.stop.store(true, Ordering::Relaxed);
        }
        let running = std::mem::take(&mut self.sessions)
            .into_values()
            .map(|s| s.threads);
        for threads in running.chain(self.finishing.drain(..)) {
            let _ = threads.join();
        }
    }
}

/// Whether this process serves a test server, which alone takes `record.testStall`.
fn test_hooks() -> bool {
    std::env::var("CHURCH_HUB_TEST_MIXING_HOOKS").is_ok_and(|v| v == "true")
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
                self.stop(id, ctx)
            }
            "testStall" if test_hooks() => {
                let StallArgs {
                    id,
                    drain_ms,
                    sync_ms,
                } = args(raw)?;
                let shared = &self.session(&id)?.shared;
                shared.stall_drain_ms.store(drain_ms, Ordering::Relaxed);
                shared.stall_sync_ms.store(sync_ms, Ordering::Relaxed);
                crate::log!(
                    Warning,
                    "recording {id}: the drain will stall {drain_ms} ms before its last frames, the disk {sync_ms} ms before the sync (test)"
                );
                Ok(json!({}))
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

    fn stream_lost(&mut self, device: &str, _reason: &str, ctx: &mut Ctx) {
        let lost: Vec<String> = self
            .sessions
            .iter()
            .filter(|(_, s)| s.device == device && !ctx.engine.runs(device, s.node))
            .map(|(id, _)| id.clone())
            .collect();
        for id in lost {
            // Its node went with the stream: the drain hands on what came before and the disk closes the files on
            // its own.
            let session = self.sessions.remove(&id).expect("listed above");
            session.shared.stop.store(true, Ordering::Relaxed);
            let frames = session.shared.frames.load(Ordering::Relaxed);
            let dropped = session.dropped_frames();
            self.finishing.push(session.threads);
            ctx.out.event(
                "record.ended",
                json!({ "id": id, "reason": "deviceLost", "frames": frames, "droppedFrames": dropped }),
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
        self.finishing.retain(|threads| !threads.is_finished());
        for id in ended {
            let session = self.sessions.remove(&id).expect("listed above");
            let _ = ctx.engine.remove_node(&session.device, session.node);
            // Done: the disk has closed its files and is returning; the drain stops as it sees it.
            session.shared.stop.store(true, Ordering::Relaxed);
            let dropped = session.dropped_frames();
            let result = session.threads.join();
            let frames = session.shared.frames.load(Ordering::Relaxed);
            let error = result.err().unwrap_or_else(|| "the recording ended".into());
            crate::log!(Error, "recording {id} ended: {error}");
            ctx.out.event(
                "record.ended",
                json!({ "id": id, "error": error, "frames": frames, "droppedFrames": dropped }),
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

    /// Closes the recording's node first (the device is free before anything waits on the disk), then answers from
    /// a thread of its own once the disk has written the backlog and every track reads to its end: the request loop
    /// never waits on the disk, and one that doesn't get there within STOP_TIMEOUT answers `timeout`.
    fn stop(&mut self, id: String, ctx: &mut Ctx) -> Result<Value, Failure> {
        let session = self
            .sessions
            .remove(&id)
            .ok_or_else(|| Failure::failed(format!("No recording {id} running")))?;
        let _ = ctx.engine.remove_node(&session.device, session.node);
        session.shared.stop.store(true, Ordering::Relaxed);
        self.finishing.push(session.threads);
        let responder = ctx.defer(STOP_TIMEOUT);
        let (readable, tap, shared) = (session.readable, session.tap, session.shared);
        std::thread::Builder::new()
            .name(format!("record-stop-{id}"))
            .spawn(move || {
                let outcome = readable
                    .recv()
                    .unwrap_or_else(|_| Err("the recording's writer stopped unexpectedly".into()));
                let dropped = dropped_frames(&tap, &shared);
                match &outcome {
                    Ok(frames) if dropped > 0 => crate::log!(
                        Warning,
                        "recording {id} stopped: {frames} frames, {dropped} dropped"
                    ),
                    Ok(frames) => crate::log!(Info, "recording {id} stopped: {frames} frames"),
                    Err(e) => crate::log!(Error, "recording {id} stopped with an error: {e}"),
                }
                if responder.is_cancelled() {
                    crate::log!(Warning, "recording {id}: the stop's answer came too late");
                }
                responder.reply(
                    outcome
                        .map(|frames| json!({ "frames": frames, "droppedFrames": dropped }))
                        .map_err(Failure::failed),
                );
            })
            .map_err(|e| Failure::failed(format!("No thread to stop a recording: {e}")))?;
        Ok(Value::Null)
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
        if let Some(open) = ctx.engine.stream(&a.device_id, &options) {
            fits(&open.info, a.sample_rate, &inputs).map_err(Failure::failed)?;
        }
        let rate = ctx
            .engine
            .rate(&a.device_id)
            .or(a.sample_rate)
            .unwrap_or(48_000);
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
            .stream_of(&a.device_id, node)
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
        let handles: std::io::Result<Vec<_>> = writers.iter().map(WavWriter::sync_handle).collect();
        let syncer = match handles.and_then(|h| Syncer::new(format!("record-sync-{}", a.id), h)) {
            Ok(syncer) => syncer,
            Err(e) => return refuse(ctx.engine, format!("No disk sync for the tracks: {e}")),
        };
        let (to_disk, backlog) = mpsc::channel();
        let (tell_readable, readable) = mpsc::channel();
        let disk = disk::Disk {
            id: a.id.clone(),
            backlog,
            writers,
            batch_frames: rate as usize,
            shared: shared.clone(),
            out: ctx.out.clone(),
            readable: tell_readable,
            syncer,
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
                threads: Threads { drain, disk },
                readable,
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
