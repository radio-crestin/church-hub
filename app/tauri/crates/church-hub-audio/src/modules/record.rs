//! `record.*`: multitrack recording, each chosen input of a device into its own mono 24-bit WAV, written as it
//! comes by a thread of its own (the audio thread only copies into a tap).
//! - `record.start {id, deviceId, tracks: [{input, path}], sampleRate?, bufferFrames?, append?, levelsMs?}`: opens
//!   the device (or joins its open stream) and starts writing; `input` is 0-based; `append` continues files a
//!   pause or a crash left, each cut to the shortest so the tracks stay in step. → `{sampleRate, deviceName}`
//! - `record.pause {id, paused}`: paused, the inputs are still metered but nothing is written, so the files leave
//!   the paused stretch out. → `{frames}`
//! - `record.stop {id}`: closes its node (the stream with its last one), drains, and answers once every track reads
//!   to its last frame, within `STOP_TIMEOUT` (else `timeout`); the disk sync goes on in the background, so a busy
//!   disk never holds up the stop or the requests after it. → `{frames, droppedFrames}`
//! - `record.status`: every recording running. → `{recordings: [...]}`
//! - `record.testStall {id, drainMs?, syncMs?}`: test servers only (CHURCH_HUB_TEST_MIXING_HOOKS=true): the writer
//!   stalls, once stopped, before its last frames (`drainMs`: a stop that can't answer) or before the disk sync
//!   (`syncMs`), as a disk that doesn't answer.
//!
//! Events: `record.levels {id, peaks, frames}` (each track's peak in dBFS since the last one, every `levelsMs`,
//! 100 by default, 0 for none), `record.ended {id, error?, reason?, frames}` when one ends without being asked
//! (a file that can't be written, the device gone), and `record.finished {id, frames, error?}` once a recording's
//! files are on the disk and closed (or why they couldn't be).

use crate::out::Out;
use crate::protocol::{args, Failure};
use crate::registry::{Ctx, Module};
use audio_io::{
    NodeId, StreamInfo, StreamOptions, Syncer, Tap, TapCounters, TapReader, TapSource, WavWriter,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

/// How much the tap holds while the writer is busy (a slow disk): two seconds.
const TAP_SECONDS: usize = 2;
const WRITE_EVERY: Duration = Duration::from_millis(20);
const SYNC_EVERY: Duration = Duration::from_secs(1);
/// How long a stop may take to drain and bring the headers up to date before it answers `timeout`.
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

/// What the writer thread and the module share.
#[derive(Default)]
struct Shared {
    stop: AtomicBool,
    paused: AtomicBool,
    frames: AtomicU64,
    done: AtomicBool,
    /// Test servers only (`record.testStall`): ms the writer stalls before its last frames, and before the sync.
    stall_drain_ms: AtomicU64,
    stall_sync_ms: AtomicU64,
}

type Written = JoinHandle<Result<u64, String>>;

struct Session {
    device: String,
    node: NodeId,
    tracks: usize,
    sample_rate: u32,
    shared: Arc<Shared>,
    thread: Written,
    /// The writer's frames once every track reads to its end (or why not), before the disk sync.
    readable: Receiver<Result<u64, String>>,
    tap: TapCounters,
}

#[derive(Default)]
pub struct Record {
    sessions: BTreeMap<String, Session>,
    /// Writers told to stop, syncing their files in the background.
    finishing: Vec<Written>,
}

/// The process is exiting (stdin closed): every writer stops and closes its files before it goes.
impl Drop for Record {
    fn drop(&mut self) {
        for session in self.sessions.values() {
            session.shared.stop.store(true, Ordering::Relaxed);
        }
        let running = std::mem::take(&mut self.sessions)
            .into_values()
            .map(|s| s.thread);
        for thread in running.chain(self.finishing.drain(..)) {
            if thread.join().is_err() {
                crate::log!(Error, "a recording's writer panicked");
            }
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
                    "recording {id}: the writer will stall {drain_ms} ms before its last frames, {sync_ms} ms before the sync (test)"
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
                "droppedFrames": s.tap.dropped_frames(),
            })).collect::<Vec<_>>() }),
            ),
            _ => Err(Failure::unknown_action(&format!("record.{action}"))),
        }
    }

    fn stream_lost(&mut self, device: &str, _reason: &str, ctx: &mut Ctx) {
        let lost: Vec<String> = self
            .sessions
            .iter()
            .filter(|(_, s)| s.device == device)
            .map(|(id, _)| id.clone())
            .collect();
        for id in lost {
            // Its node went with the stream: the writer drains what came before and closes the files on its own.
            let session = self.sessions.remove(&id).expect("listed above");
            session.shared.stop.store(true, Ordering::Relaxed);
            let frames = session.shared.frames.load(Ordering::Relaxed);
            self.finishing.push(session.thread);
            ctx.out.event(
                "record.ended",
                json!({ "id": id, "reason": "deviceLost", "frames": frames }),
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
        self.finishing.retain(|thread| !thread.is_finished());
        for id in ended {
            let session = self.sessions.remove(&id).expect("listed above");
            let _ = ctx.engine.remove_node(&session.device, session.node);
            // Done: the writer has closed its files and is returning.
            let result = session
                .thread
                .join()
                .unwrap_or_else(|_| Err("the recording's writer stopped unexpectedly".into()));
            let frames = session.shared.frames.load(Ordering::Relaxed);
            let error = result.err().unwrap_or_else(|| "the recording ended".into());
            crate::log!(Error, "recording {id} ended: {error}");
            ctx.out.event(
                "record.ended",
                json!({ "id": id, "error": error, "frames": frames }),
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
    /// a thread of its own once the writer has drained and every track reads to its end: the request loop never
    /// waits on the disk, and a writer that doesn't get there within STOP_TIMEOUT answers `timeout`.
    fn stop(&mut self, id: String, ctx: &mut Ctx) -> Result<Value, Failure> {
        let session = self
            .sessions
            .remove(&id)
            .ok_or_else(|| Failure::failed(format!("No recording {id} running")))?;
        let _ = ctx.engine.remove_node(&session.device, session.node);
        session.shared.stop.store(true, Ordering::Relaxed);
        self.finishing.push(session.thread);
        let responder = ctx.defer(STOP_TIMEOUT);
        let (readable, tap) = (session.readable, session.tap);
        std::thread::Builder::new()
            .name(format!("record-stop-{id}"))
            .spawn(move || {
                let outcome = readable
                    .recv()
                    .unwrap_or_else(|_| Err("the recording's writer stopped unexpectedly".into()));
                let dropped = tap.dropped_frames();
                match &outcome {
                    Ok(frames) => crate::log!(
                        Info,
                        "recording {id} stopped: {frames} frames, {dropped} dropped"
                    ),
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
        let handles: std::io::Result<Vec<_>> = writers.iter().map(WavWriter::sync_handle).collect();
        let syncer = match handles.and_then(|h| Syncer::new(format!("record-sync-{}", a.id), h)) {
            Ok(syncer) => syncer,
            Err(e) => return refuse(ctx.engine, format!("No disk sync for the tracks: {e}")),
        };
        let (tell_readable, readable) = channel();
        let worker = Writer {
            id: a.id.clone(),
            reader,
            writers,
            shared: shared.clone(),
            out: ctx.out.clone(),
            levels_every: Duration::from_millis(a.levels_ms.unwrap_or(100)),
            readable: tell_readable,
            syncer,
        };
        let thread = std::thread::Builder::new()
            .name(format!("record-{}", a.id))
            .spawn(move || worker.run())
            .map_err(|e| Failure::failed(e.to_string()))?;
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
                thread,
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

struct Writer {
    id: String,
    reader: TapReader,
    writers: Vec<WavWriter>,
    shared: Arc<Shared>,
    out: Out,
    levels_every: Duration,
    readable: Sender<Result<u64, String>>,
    /// Puts the tracks on the disk every `SYNC_EVERY`, never holding up the writing.
    syncer: Syncer,
}

/// Test servers only: sleeps the stall `record.testStall` set, once.
fn stall(ms: &AtomicU64) {
    let ms = ms.swap(0, Ordering::Relaxed);
    if ms > 0 {
        std::thread::sleep(Duration::from_millis(ms));
    }
}

impl Writer {
    /// Writes until stopped (or a write fails), says when every track reads to its end (the stop answers then),
    /// then syncs and closes the files, slow on a busy disk, and says so with `record.finished`.
    fn run(mut self) -> Result<u64, String> {
        let readable = self.write_until_stopped().and_then(|()| {
            self.writers
                .iter_mut()
                .try_for_each(|w| w.flush())
                .map_err(|e| e.to_string())
        });
        let frames = self.shared.frames.load(Ordering::Relaxed);
        // Nobody listens when it ended on its own: the tick reports it then.
        let _ = self.readable.send(readable.clone().map(|()| frames));
        stall(&self.shared.stall_sync_ms);
        let synced = self.syncer.stop().map_or(Ok(()), Err);
        let finished = synced.and_then(|()| {
            self.writers
                .drain(..)
                .try_for_each(|w| w.finish())
                .map_err(|e| e.to_string())
        });
        let result = readable.and(finished);
        match &result {
            Ok(()) => crate::log!(Info, "recording {}: {frames} frames on disk", self.id),
            Err(e) => crate::log!(
                Error,
                "recording {}: the files could not be closed: {e}",
                self.id
            ),
        }
        self.out.event(
            "record.finished",
            json!({ "id": self.id, "frames": frames, "error": result.as_ref().err() }),
        );
        if result.is_err() {
            self.shared.done.store(true, Ordering::Relaxed);
        }
        result.map(|()| frames)
    }

    fn write_until_stopped(&mut self) -> Result<(), String> {
        let tracks = self.writers.len();
        let mut interleaved = Vec::new();
        let mut mono = Vec::new();
        let mut peaks = vec![0f32; tracks];
        let mut last_sync = Instant::now();
        let mut last_levels = Instant::now();
        loop {
            let stopping = self.shared.stop.load(Ordering::Relaxed);
            if stopping {
                stall(&self.shared.stall_drain_ms);
            }
            interleaved.clear();
            let frames = self.reader.read_into(&mut interleaved);
            for (i, sample) in interleaved.iter().enumerate() {
                let peak = &mut peaks[i % tracks];
                *peak = peak.max(sample.abs());
            }
            if frames > 0 && !self.shared.paused.load(Ordering::Relaxed) {
                for (t, writer) in self.writers.iter_mut().enumerate() {
                    mono.clear();
                    mono.extend(interleaved.iter().skip(t).step_by(tracks));
                    writer
                        .write(&mono)
                        .map_err(|e| format!("Writing track {}: {e}", t + 1))?;
                }
                self.shared
                    .frames
                    .fetch_add(frames as u64, Ordering::Relaxed);
            }
            if last_sync.elapsed() >= SYNC_EVERY {
                for writer in self.writers.iter_mut() {
                    writer.flush().map_err(|e| e.to_string())?;
                }
                self.syncer.sync();
                last_sync = Instant::now();
            }
            if let Some(e) = self.syncer.failed() {
                return Err(format!("Putting the tracks on the disk: {e}"));
            }
            if !self.levels_every.is_zero() && last_levels.elapsed() >= self.levels_every {
                let db: Vec<f32> = peaks
                    .iter()
                    .map(|p| ((20.0 * p.max(1e-6).log10()) * 10.0).round() / 10.0)
                    .collect();
                self.out.event(
                    "record.levels",
                    json!({ "id": self.id, "peaks": db, "frames": self.shared.frames.load(Ordering::Relaxed) }),
                );
                peaks.iter_mut().for_each(|p| *p = 0.0);
                last_levels = Instant::now();
            }
            if stopping {
                return Ok(());
            }
            std::thread::sleep(WRITE_EVERY);
        }
    }
}

#[cfg(test)]
mod tests {
    use crate::out::capture::Lines;
    use crate::serve::{reply_to as request, Server};
    use audio_io::{WavReader, WavWriter};
    use serde_json::json;
    use std::time::Duration;

    fn temp_dir(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "church-hub-audio-record-{}-{name}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn records_each_input_into_its_own_file_and_leaves_pauses_out() {
        let lines = Lines::default();
        let mut server = Server::new(lines.out(), crate::modules::all());
        let dir = temp_dir("practice");
        let tracks = json!([
            { "input": 0, "path": dir.join("1.wav") },
            { "input": 8, "path": dir.join("9.wav") },
        ]);
        let started = request(
            &mut server,
            &lines,
            "record.start",
            json!({ "id": "r1", "deviceId": "practice", "tracks": tracks, "levelsMs": 50 }),
        );
        assert_eq!(started["result"]["sampleRate"], 48_000, "{started}");
        std::thread::sleep(Duration::from_millis(300));
        let paused = request(
            &mut server,
            &lines,
            "record.pause",
            json!({ "id": "r1", "paused": true }),
        );
        let at_pause = paused["result"]["frames"].as_u64().unwrap();
        std::thread::sleep(Duration::from_millis(300));
        let status = request(&mut server, &lines, "record.status", json!({}));
        assert_eq!(status["result"]["recordings"][0]["paused"], true);
        let stopped = request(&mut server, &lines, "record.stop", json!({ "id": "r1" }));
        let frames = stopped["result"]["frames"].as_u64().unwrap();
        assert!(frames >= 9_600, "{stopped}");
        // Paused for 300 ms: at most what was on its way when the pause came.
        assert!(
            frames < at_pause + 4_800,
            "{frames} after pausing at {at_pause}"
        );
        for name in ["1.wav", "9.wav"] {
            let reader = WavReader::open(&dir.join(name)).unwrap();
            assert_eq!((reader.channels(), reader.frames()), (1, frames));
        }
        let mut kick = Vec::new();
        WavReader::open(&dir.join("1.wav"))
            .unwrap()
            .read(48_000, &mut kick)
            .unwrap();
        assert!(
            kick.iter().any(|s| s.abs() > 0.05),
            "the practice band's kick is in the file"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn append_cuts_the_tracks_a_crash_left_to_the_shortest_and_goes_on_in_step() {
        let lines = Lines::default();
        let mut server = Server::new(lines.out(), crate::modules::all());
        let dir = temp_dir("append");
        std::fs::create_dir_all(&dir).unwrap();
        for (name, frames) in [("1.wav", 4_800), ("2.wav", 3_000)] {
            let mut writer = WavWriter::create(&dir.join(name), 1, 48_000).unwrap();
            writer.write(&vec![0.5; frames]).unwrap();
            // Dropped without finish, as a crash leaves it.
            drop(writer);
        }
        let tracks = json!([
            { "input": 0, "path": dir.join("1.wav") },
            { "input": 1, "path": dir.join("2.wav") },
        ]);
        let started = request(
            &mut server,
            &lines,
            "record.start",
            json!({ "id": "r3", "deviceId": "practice", "tracks": tracks, "append": true, "levelsMs": 0 }),
        );
        assert_eq!(started["result"]["sampleRate"], 48_000, "{started}");
        std::thread::sleep(Duration::from_millis(100));
        let stopped = request(&mut server, &lines, "record.stop", json!({ "id": "r3" }));
        let frames = stopped["result"]["frames"].as_u64().unwrap();
        assert!(frames > 3_000, "{stopped}");
        for name in ["1.wav", "2.wav"] {
            let mut reader = WavReader::open(&dir.join(name)).unwrap();
            assert_eq!(reader.frames(), frames, "{name}");
            let mut kept = Vec::new();
            reader.read(3_000, &mut kept).unwrap();
            assert!(kept.iter().all(|s| (s - 0.5).abs() < 1e-6), "{name}");
        }
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn refuses_another_rate_on_an_open_stream_and_leaves_it_as_it_was() {
        let lines = Lines::default();
        let mut server = Server::new(lines.out(), crate::modules::all());
        let dir = temp_dir("rate");
        let first = request(
            &mut server,
            &lines,
            "record.start",
            json!({ "id": "r4", "deviceId": "practice", "tracks": [{ "input": 0, "path": dir.join("1.wav") }], "levelsMs": 0 }),
        );
        assert_eq!(first["result"]["sampleRate"], 48_000, "{first}");
        let second = request(
            &mut server,
            &lines,
            "record.start",
            json!({ "id": "r5", "deviceId": "practice", "sampleRate": 44_100, "tracks": [{ "input": 1, "path": dir.join("2.wav") }] }),
        );
        assert!(second["error"]["message"]
            .as_str()
            .unwrap()
            .contains("not 44100 Hz"));
        assert!(!dir.join("2.wav").exists());
        let streams = request(&mut server, &lines, "devices.streams", json!({}));
        assert_eq!(streams["result"]["streams"][0]["nodes"], 1);
        request(&mut server, &lines, "record.stop", json!({ "id": "r4" }));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn refuses_an_input_the_device_does_not_have_and_opens_nothing() {
        let lines = Lines::default();
        let mut server = Server::new(lines.out(), crate::modules::all());
        let dir = temp_dir("refused");
        let reply = request(
            &mut server,
            &lines,
            "record.start",
            json!({ "id": "r2", "deviceId": "practice", "tracks": [{ "input": 40, "path": dir.join("41.wav") }] }),
        );
        assert_eq!(reply["error"]["code"], "failed");
        assert!(reply["error"]["message"]
            .as_str()
            .unwrap()
            .contains("no input 41"));
        let streams = request(&mut server, &lines, "devices.streams", json!({}));
        assert_eq!(streams["result"]["streams"], json!([]));
    }
}
