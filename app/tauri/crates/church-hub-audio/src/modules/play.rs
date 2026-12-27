//! `play.*`: plays WAV tracks into chosen outputs of a device (a recording back through the mixer's channels: the
//! virtual soundcheck). A thread of its own reads the files ahead into a feed; the audio thread only mixes it in.
//! - `play.start {id, deviceId, tracks: [{path, output, fileChannel?, gain?}], startFrame?, endFrame?, loop?,
//!   paused?, sampleRate?, bufferFrames?, positionMs?}`: `output` is 0-based; `loop` is `{startFrame, endFrame}`;
//!   `sampleRate`, when given, must be the files' own. → `{sampleRate, frames, deviceName}` (`frames`: the longest
//!   track)
//! - `play.update {id, paused?, gains?, seekFrame?, loop?}`: `gains` one per track (0 mutes); `loop: null` ends
//!   looping. A seek or a new loop starts a new reader on the same open stream (the old one plays on if the new one
//!   can't start). → `{positionFrame}`
//!
//! A loop is played round once the position reaches its end; a position already past it plays to the end of the
//! tracks first, then goes round the loop.
//! - `play.stop {id}` → `{positionFrame}`
//! - `play.status` → `{players: [...]}`
//!
//! Events: `play.position {id, frame}` every `positionMs` while it plays (200 by default, 0 for none) and
//! `play.ended {id, frame, error?}` when it runs out (no loop), can't read a file, or the device is gone.

use crate::out::Out;
use crate::protocol::{args, Failure};
use crate::registry::{Ctx, Module};
use audio_io::{Feed, FeedState, FeedWriter, NodeId, StreamOptions, WavReader};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::Duration;

/// Read ahead: half a second at 48 kHz, in chunks of this many frames.
const AHEAD_FRAMES: usize = 24_000;
const CHUNK_FRAMES: usize = 2_048;

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Track {
    path: PathBuf,
    output: usize,
    #[serde(default)]
    file_channel: usize,
    gain: Option<f32>,
}

#[derive(Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Loop {
    start_frame: u64,
    end_frame: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct StartArgs {
    id: String,
    device_id: String,
    tracks: Vec<Track>,
    #[serde(default)]
    start_frame: u64,
    end_frame: Option<u64>,
    #[serde(rename = "loop")]
    looping: Option<Loop>,
    #[serde(default)]
    paused: bool,
    sample_rate: Option<u32>,
    buffer_frames: Option<u32>,
    position_ms: Option<u64>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct UpdateArgs {
    id: String,
    paused: Option<bool>,
    gains: Option<Vec<f32>>,
    seek_frame: Option<u64>,
    /// Absent: unchanged; null: no loop.
    #[serde(default, rename = "loop", deserialize_with = "present")]
    looping: Option<Option<Loop>>,
}

/// A field that is there, even as null, is `Some`: absent stays `None` (serde's `default`).
fn present<'de, D, T>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
where
    D: serde::Deserializer<'de>,
    T: Deserialize<'de>,
{
    Option::<T>::deserialize(deserializer).map(Some)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct IdArgs {
    id: String,
}

/// What one run of the reader plays: from `start` to `end`, then round `looping` if set.
#[derive(Clone, Copy)]
struct Span {
    start: u64,
    end: u64,
    looping: Option<Loop>,
}

impl Span {
    /// The loop, when it has a length.
    fn round(&self) -> Option<Loop> {
        self.looping.filter(|l| l.end_frame > l.start_frame)
    }

    /// Where a stretch read from `at` stops: the loop's end while `at` is before it, else the end (a start past
    /// the loop plays to the end, then goes round the loop).
    fn until(&self, at: u64) -> u64 {
        match self.round() {
            Some(l) if at < l.end_frame => l.end_frame,
            _ => self.end,
        }
    }

    /// The file frame `played` frames after `start`, the way the reader goes: up to `until(start)`, then round the
    /// loop.
    fn position(&self, played: u64) -> u64 {
        let first = self.until(self.start).saturating_sub(self.start);
        match self.round() {
            Some(l) if played >= first => {
                l.start_frame + (played - first) % (l.end_frame - l.start_frame)
            }
            _ => (self.start + played).min(self.end),
        }
    }
}

/// The reader thread and the feed node of one run; a seek or a new loop starts another.
struct Run {
    node: NodeId,
    feed: Arc<FeedState>,
    span: Span,
    stop: Arc<AtomicBool>,
    thread: Option<JoinHandle<()>>,
    /// The reader failed: why.
    error: Arc<std::sync::Mutex<Option<String>>>,
}

impl Run {
    fn position(&self) -> u64 {
        self.span.position(self.feed.played.load(Ordering::Relaxed))
    }

    /// Played to the end (no loop): the reader is done and the feed ran dry.
    fn ended(&self) -> bool {
        self.feed.finished.load(Ordering::Relaxed)
            && self.thread.as_ref().is_none_or(|t| t.is_finished())
    }

    fn stop(&mut self, ctx: &mut Ctx, device: &str) {
        self.stop.store(true, Ordering::Relaxed);
        let _ = ctx.engine.remove_node(device, self.node);
        if let Some(thread) = self.thread.take() {
            if thread.join().is_err() {
                crate::log!(Error, "a playback reader panicked");
            }
        }
    }
}

struct Player {
    device: String,
    options: StreamOptions,
    tracks: Vec<Track>,
    gains: Vec<f32>,
    sample_rate: u32,
    frames: u64,
    end: u64,
    looping: Option<Loop>,
    position_every: Duration,
    run: Run,
}

#[derive(Default)]
pub struct Play {
    players: BTreeMap<String, Player>,
}

impl Module for Play {
    fn namespace(&self) -> &'static str {
        "play"
    }

    fn handle(&mut self, action: &str, raw: Value, ctx: &mut Ctx) -> Result<Value, Failure> {
        match action {
            "start" => self.start(args(raw)?, ctx),
            "update" => self.update(args(raw)?, ctx),
            "stop" => {
                let IdArgs { id } = args(raw)?;
                let mut player = self
                    .players
                    .remove(&id)
                    .ok_or_else(|| Failure::failed(format!("No playback {id}")))?;
                let position = player.run.position();
                player.run.stop(ctx, &player.device);
                Ok(json!({ "positionFrame": position }))
            }
            "status" => Ok(json!({ "players": self.players.iter().map(|(id, p)| json!({
                "id": id,
                "deviceId": p.device,
                "positionFrame": p.run.position(),
                "frames": p.frames,
                "sampleRate": p.sample_rate,
                "paused": p.run.feed.paused.load(Ordering::Relaxed),
                "gains": p.gains,
                "loop": p.looping.map(|l| json!({ "startFrame": l.start_frame, "endFrame": l.end_frame })),
                "starvedFrames": p.run.feed.starved_frames.load(Ordering::Relaxed),
            })).collect::<Vec<_>>() })),
            _ => Err(Failure::unknown_action(&format!("play.{action}"))),
        }
    }

    fn stream_lost(&mut self, device: &str, _reason: &str, ctx: &mut Ctx) {
        let lost: Vec<String> = self
            .players
            .iter()
            .filter(|(_, p)| p.device == device && !ctx.engine.runs(device, p.run.node))
            .map(|(id, _)| id.clone())
            .collect();
        for id in lost {
            let mut player = self.players.remove(&id).expect("listed above");
            let frame = player.run.position();
            player.run.stop(ctx, device);
            ctx.out.event(
                "play.ended",
                json!({ "id": id, "frame": frame, "error": "The audio device went away" }),
            );
        }
    }

    fn tick(&mut self, ctx: &mut Ctx) {
        let mut ended = Vec::new();
        for (id, player) in self.players.iter_mut() {
            let error = player.run.error.lock().ok().and_then(|e| e.clone());
            if error.is_some() || player.run.ended() {
                ended.push((id.clone(), error));
            }
        }
        for (id, error) in ended {
            let mut player = self.players.remove(&id).expect("listed above");
            let frame = player.run.position();
            player.run.stop(ctx, &player.device);
            let mut fields = json!({ "id": id, "frame": frame });
            if let Some(error) = error {
                fields["error"] = json!(error);
            }
            ctx.out.event("play.ended", fields);
        }
    }
}

impl Play {
    fn start(&mut self, a: StartArgs, ctx: &mut Ctx) -> Result<Value, Failure> {
        if self.players.contains_key(&a.id) {
            return Err(Failure::failed(format!(
                "Playback {} is already running",
                a.id
            )));
        }
        if a.tracks.is_empty() {
            return Err(Failure::bad_request("Nothing to play: no tracks"));
        }
        // Each file once, for its length and rate, before anything opens.
        let mut frames = 0u64;
        let mut file_rate = None;
        for track in &a.tracks {
            let reader = WavReader::open(&track.path)
                .map_err(|e| Failure::failed(format!("{}: {e}", track.path.display())))?;
            if track.file_channel >= reader.channels() as usize {
                return Err(Failure::bad_request(format!(
                    "{} has {} channels: no channel {}",
                    track.path.display(),
                    reader.channels(),
                    track.file_channel + 1
                )));
            }
            match file_rate {
                Some(rate) if rate != reader.sample_rate() => {
                    return Err(Failure::failed("The tracks are at different sample rates"))
                }
                _ => file_rate = Some(reader.sample_rate()),
            }
            frames = frames.max(reader.frames());
        }
        let file_rate = file_rate.expect("one track at least");
        let rate = a.sample_rate.unwrap_or(file_rate);
        if rate != file_rate {
            return Err(Failure::bad_request(format!(
                "The tracks are at {file_rate} Hz: they can't play at {rate} Hz"
            )));
        }
        let mut options = StreamOptions {
            sample_rate: Some(rate),
            input: false,
            ..StreamOptions::default()
        };
        if let Some(buffer) = a.buffer_frames {
            options.buffer_frames = buffer;
        }
        // Beside a mix or a recording that runs it plays at their rate.
        let open = ctx.engine.info(&a.device_id);
        if let Some(open) = open.filter(|open| open.sample_rate != rate) {
            return Err(Failure::failed(format!(
                "{} already runs at {} Hz; the tracks are at {rate} Hz",
                open.device_name, open.sample_rate
            )));
        }
        let end = a.end_frame.unwrap_or(frames).min(frames);
        let gains: Vec<f32> = a.tracks.iter().map(|t| t.gain.unwrap_or(1.0)).collect();
        let span = Span {
            start: a.start_frame.min(end),
            end,
            looping: a.looping,
        };
        let mut run = launch(
            ctx,
            &a.id,
            &a.device_id,
            &options,
            &a.tracks,
            &gains,
            span,
            a.paused,
        )?;
        let info = ctx
            .engine
            .stream_of(&a.device_id, run.node)
            .expect("runs the feed")
            .info
            .clone();
        if let Some(max) = a
            .tracks
            .iter()
            .map(|t| t.output)
            .max()
            .filter(|m| *m >= info.output_channels as usize)
        {
            run.stop(ctx, &a.device_id);
            return Err(Failure::failed(format!(
                "{} has {} outputs: there is no output {}",
                info.device_name,
                info.output_channels,
                max + 1
            )));
        }
        let position_every = Duration::from_millis(a.position_ms.unwrap_or(200));
        spawn_position_events(ctx.out.clone(), a.id.clone(), &run, position_every);
        crate::log!(
            Info,
            "playing {} on {}: {} tracks from frame {}",
            a.id,
            info.device_name,
            a.tracks.len(),
            span.start
        );
        self.players.insert(
            a.id.clone(),
            Player {
                device: a.device_id,
                options,
                tracks: a.tracks,
                gains,
                sample_rate: rate,
                frames,
                end,
                looping: a.looping,
                position_every,
                run,
            },
        );
        Ok(json!({ "sampleRate": rate, "frames": frames, "deviceName": info.device_name }))
    }

    fn update(&mut self, a: UpdateArgs, ctx: &mut Ctx) -> Result<Value, Failure> {
        let player = self
            .players
            .get_mut(&a.id)
            .ok_or_else(|| Failure::failed(format!("No playback {}", a.id)))?;
        if let Some(gains) = a.gains {
            if gains.len() != player.tracks.len() {
                return Err(Failure::bad_request(format!(
                    "{} gains for {} tracks",
                    gains.len(),
                    player.tracks.len()
                )));
            }
            for (track, gain) in gains.iter().enumerate() {
                player.run.feed.set_gain(track, *gain);
            }
            player.gains = gains;
        }
        if a.seek_frame.is_some() || a.looping.is_some() {
            let looping = a.looping.unwrap_or(player.looping);
            let paused = a
                .paused
                .unwrap_or_else(|| player.run.feed.paused.load(Ordering::Relaxed));
            let from = a
                .seek_frame
                .unwrap_or_else(|| player.run.position())
                .min(player.end);
            let span = Span {
                start: from,
                end: player.end,
                looping,
            };
            // The new run joins the stream before the old one leaves it, so the device stays open; if it can't
            // start, the old one plays on.
            let run = launch(
                ctx,
                &a.id,
                &player.device,
                &player.options,
                &player.tracks,
                &player.gains,
                span,
                paused,
            )?;
            player.run.feed.paused.store(true, Ordering::Relaxed);
            let mut old = std::mem::replace(&mut player.run, run);
            old.stop(ctx, &player.device);
            player.looping = looping;
            spawn_position_events(
                ctx.out.clone(),
                a.id.clone(),
                &player.run,
                player.position_every,
            );
        } else if let Some(paused) = a.paused {
            player.run.feed.paused.store(paused, Ordering::Relaxed);
        }
        Ok(json!({ "positionFrame": player.run.position() }))
    }
}

/// Opens the files at `span.start`, adds the feed to the device and starts the reader.
#[allow(clippy::too_many_arguments)]
fn launch(
    ctx: &mut Ctx,
    id: &str,
    device: &str,
    options: &StreamOptions,
    tracks: &[Track],
    gains: &[f32],
    span: Span,
    paused: bool,
) -> Result<Run, Failure> {
    let mut readers = Vec::with_capacity(tracks.len());
    for track in tracks {
        let mut reader = WavReader::open(&track.path)
            .map_err(|e| Failure::failed(format!("{}: {e}", track.path.display())))?;
        reader
            .seek(span.start)
            .map_err(|e| Failure::failed(format!("{}: {e}", track.path.display())))?;
        readers.push((reader, track.file_channel));
    }
    let (feed, writer) = Feed::new(tracks.iter().map(|t| t.output).collect(), AHEAD_FRAMES);
    for (track, gain) in gains.iter().enumerate() {
        writer.state.set_gain(track, *gain);
    }
    writer.state.paused.store(paused, Ordering::Relaxed);
    let state = writer.state.clone();
    let stop = Arc::new(AtomicBool::new(false));
    let error = Arc::new(std::sync::Mutex::new(None));
    let mut reader = Reader {
        readers,
        writer,
        span,
        at: span.start,
        stop: stop.clone(),
    };
    // Read ahead before the device starts, so it doesn't begin with a gap.
    reader.fill().map_err(Failure::failed)?;
    let node = ctx
        .engine
        .add_node(device, options, Box::new(feed))
        .map_err(Failure::failed)?;
    let failed = error.clone();
    let thread = std::thread::Builder::new()
        .name(format!("play-{id}"))
        .spawn(move || {
            if let Err(e) = reader.run() {
                crate::log!(Error, "playback reader: {e}");
                if let Ok(mut slot) = failed.lock() {
                    *slot = Some(e);
                }
            }
        });
    let thread = match thread {
        Ok(thread) => thread,
        Err(e) => {
            stop.store(true, Ordering::Relaxed);
            let _ = ctx.engine.remove_node(device, node);
            return Err(Failure::failed(e.to_string()));
        }
    };
    Ok(Run {
        node,
        feed: state,
        span,
        stop,
        thread: Some(thread),
        error,
    })
}

/// `play.position` every `every` while playing, from a thread of its own (the request loop ticks only twice a
/// second); it ends with the run.
fn spawn_position_events(out: Out, id: String, run: &Run, every: Duration) {
    if every.is_zero() {
        return;
    }
    let feed = run.feed.clone();
    let stop = run.stop.clone();
    let span = run.span;
    let _ = std::thread::Builder::new()
        .name(format!("play-position-{id}"))
        .spawn(move || {
            let mut last = None;
            while !stop.load(Ordering::Relaxed) && !feed.finished.load(Ordering::Relaxed) {
                let frame = span.position(feed.played.load(Ordering::Relaxed));
                if last != Some(frame) {
                    out.event("play.position", json!({ "id": id, "frame": frame }));
                    last = Some(frame);
                }
                std::thread::sleep(every);
            }
        });
}

struct Reader {
    readers: Vec<(WavReader, usize)>,
    writer: FeedWriter,
    span: Span,
    /// The file frame the next chunk starts at.
    at: u64,
    stop: Arc<AtomicBool>,
}

impl Reader {
    fn run(&mut self) -> Result<(), String> {
        while !self.stop.load(Ordering::Relaxed) {
            if self.writer.state.finished.load(Ordering::Relaxed) {
                // Everything is written: wait for it to play out.
                if self.writer.queued_frames() == 0 {
                    return Ok(());
                }
            } else {
                self.fill()?;
            }
            std::thread::sleep(Duration::from_millis(10));
        }
        Ok(())
    }

    /// Writes chunks while there is room, looping or finishing at the end.
    fn fill(&mut self) -> Result<(), String> {
        let tracks = self.readers.len();
        let mut chunk = Vec::with_capacity(CHUNK_FRAMES * tracks);
        let mut file = Vec::new();
        while self.writer.free_frames() >= CHUNK_FRAMES
            && !self.writer.state.finished.load(Ordering::Relaxed)
        {
            let until = self.span.until(self.at);
            if self.at >= until {
                match self.span.round() {
                    Some(l) => {
                        self.at = l.start_frame;
                        for (reader, _) in self.readers.iter_mut() {
                            reader.seek(l.start_frame).map_err(|e| e.to_string())?;
                        }
                        continue;
                    }
                    _ => {
                        self.writer.state.finished.store(true, Ordering::Relaxed);
                        return Ok(());
                    }
                }
            }
            let frames = (until - self.at).min(CHUNK_FRAMES as u64) as usize;
            chunk.clear();
            chunk.resize(frames * tracks, 0.0);
            for (t, (reader, channel)) in self.readers.iter_mut().enumerate() {
                file.clear();
                let got = reader.read(frames, &mut file).map_err(|e| e.to_string())?;
                let width = reader.channels() as usize;
                for f in 0..got {
                    chunk[f * tracks + t] = file[f * width + *channel];
                }
            }
            self.writer.write(&chunk);
            self.at += frames as u64;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::engine::Engine;
    use crate::out::capture::Lines;
    use audio_io::{Tap, TapSource, WavWriter};

    struct Rig {
        engine: Engine,
        lines: Lines,
        out: Out,
        play: Play,
        dir: PathBuf,
    }

    impl Rig {
        fn new(name: &str) -> Self {
            let dir = std::env::temp_dir().join(format!(
                "church-hub-audio-play-{}-{name}",
                std::process::id()
            ));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(&dir).unwrap();
            let lines = Lines::default();
            let out = lines.out();
            Self {
                engine: Engine::default(),
                lines,
                out,
                play: Play::default(),
                dir,
            }
        }

        /// A mono WAV of `frames` frames, every sample `value`.
        fn wav(&self, name: &str, frames: usize, value: f32) -> PathBuf {
            let path = self.dir.join(name);
            let mut writer = WavWriter::create(&path, 1, 48_000).unwrap();
            writer.write(&vec![value; frames]).unwrap();
            writer.finish().unwrap();
            path
        }

        fn call(&mut self, action: &str, args: Value) -> Result<Value, Failure> {
            let mut ctx = Ctx::for_request(&mut self.engine, &self.out, Value::from(1));
            self.play.handle(action, args, &mut ctx)
        }

        fn tick(&mut self) {
            let mut ctx = Ctx::new(&mut self.engine, &self.out);
            self.play.tick(&mut ctx);
        }
    }

    impl Drop for Rig {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.dir);
        }
    }

    fn wait_for(mut what: impl FnMut() -> bool) {
        let end = std::time::Instant::now() + Duration::from_secs(5);
        while !what() {
            assert!(std::time::Instant::now() < end, "timed out");
            std::thread::sleep(Duration::from_millis(10));
        }
    }

    #[test]
    fn plays_each_track_into_its_output_at_its_gain() {
        let mut rig = Rig::new("outputs");
        let a = rig.wav("a.wav", 96_000, 0.5);
        let b = rig.wav("b.wav", 96_000, 0.25);
        rig.call(
            "start",
            json!({ "id": "p", "deviceId": "null", "tracks": [
                { "path": a, "output": 3 },
                { "path": b, "output": 7, "gain": 0.5 },
            ] }),
        )
        .unwrap();
        // What the stream sends to the device, after the feed.
        let (tap, mut reader) = Tap::new(vec![3, 7, 0], TapSource::Output, 48_000);
        let options = StreamOptions {
            input: false,
            ..Default::default()
        };
        rig.engine
            .add_node("null", &options, Box::new(tap))
            .unwrap();
        let mut heard = Vec::new();
        wait_for(|| {
            reader.read_into(&mut heard);
            heard.len() >= 3 * 4_800
        });
        let frames: Vec<_> = heard.chunks(3).skip(10).take(100).collect();
        assert!(
            frames
                .iter()
                .all(|f| (f[0] - 0.5).abs() < 1e-3 && (f[1] - 0.125).abs() < 1e-3 && f[2] == 0.0),
            "{:?}",
            &frames[..3]
        );
    }

    #[test]
    fn pauses_seeks_and_ends_where_the_tracks_do() {
        let mut rig = Rig::new("ends");
        let a = rig.wav("a.wav", 9_600, 0.1);
        rig.call(
            "start",
            json!({ "id": "p", "deviceId": "null", "tracks": [{ "path": a, "output": 0 }], "paused": true }),
        )
        .unwrap();
        std::thread::sleep(Duration::from_millis(100));
        let held = rig
            .call("update", json!({ "id": "p", "seekFrame": 4_800 }))
            .unwrap();
        assert_eq!(held["positionFrame"], 4_800);
        std::thread::sleep(Duration::from_millis(50));
        let status = rig.call("status", json!({})).unwrap();
        assert_eq!(
            status["players"][0]["positionFrame"], 4_800,
            "paused, it stays put"
        );
        rig.call("update", json!({ "id": "p", "paused": false }))
            .unwrap();
        // 100 ms left to play.
        wait_for(|| {
            rig.tick();
            rig.play.players.is_empty()
        });
        let ended = rig
            .lines
            .take()
            .into_iter()
            .find(|l| l["event"] == "play.ended")
            .expect("play.ended");
        assert_eq!(ended["frame"], 9_600);
        assert!(ended.get("error").is_none());
        assert!(
            rig.engine.is_idle(),
            "the device closes with the last player"
        );
    }

    #[test]
    fn a_loop_plays_round_until_stopped() {
        let mut rig = Rig::new("loop");
        let a = rig.wav("a.wav", 9_600, 0.1);
        rig.call(
            "start",
            json!({ "id": "p", "deviceId": "null", "tracks": [{ "path": a, "output": 0 }],
                    "loop": { "startFrame": 2_400, "endFrame": 4_800 } }),
        )
        .unwrap();
        std::thread::sleep(Duration::from_millis(400));
        rig.tick();
        let position = rig.call("status", json!({})).unwrap()["players"][0]["positionFrame"]
            .as_u64()
            .unwrap();
        assert!((2_400..4_800).contains(&position), "{position}");
        let stopped = rig.call("stop", json!({ "id": "p" })).unwrap();
        assert!(stopped["positionFrame"].as_u64().unwrap() < 4_800);
    }

    #[test]
    fn the_position_follows_the_reader_round_the_loop_from_before_or_past_it() {
        let looping = Some(Loop {
            start_frame: 2_400,
            end_frame: 4_800,
        });
        let before = Span {
            start: 1_000,
            end: 9_600,
            looping,
        };
        assert_eq!(before.position(1_000), 2_000);
        assert_eq!(before.position(3_800), 2_400, "round at the loop's end");
        assert_eq!(before.position(4_000), 2_600);
        let past = Span {
            start: 7_200,
            end: 9_600,
            looping,
        };
        assert_eq!(
            past.position(0),
            7_200,
            "past the loop, it stays where it was sent"
        );
        assert_eq!(past.position(1_000), 8_200);
        assert_eq!(
            past.position(2_400),
            2_400,
            "round at the end of the tracks"
        );
        assert_eq!(past.position(5_000), 2_600);
    }

    #[test]
    fn a_seek_past_the_loop_answers_where_it_went() {
        let mut rig = Rig::new("seek-past-loop");
        let a = rig.wav("a.wav", 9_600, 0.1);
        rig.call(
            "start",
            json!({ "id": "p", "deviceId": "null", "tracks": [{ "path": a, "output": 0 }], "paused": true,
                    "loop": { "startFrame": 2_400, "endFrame": 4_800 } }),
        )
        .unwrap();
        let moved = rig
            .call("update", json!({ "id": "p", "seekFrame": 7_200 }))
            .unwrap();
        assert_eq!(moved["positionFrame"], 7_200);
        rig.call("update", json!({ "id": "p", "paused": false }))
            .unwrap();
        // 50 ms to the end, then round the loop.
        std::thread::sleep(Duration::from_millis(150));
        let position = rig.call("status", json!({})).unwrap()["players"][0]["positionFrame"]
            .as_u64()
            .unwrap();
        assert!((2_400..4_800).contains(&position), "{position}");
    }

    #[test]
    fn a_seek_keeps_the_device_open_and_one_that_fails_leaves_it_playing() {
        let mut rig = Rig::new("seek-stream");
        let a = rig.wav("a.wav", 480_000, 0.1);
        rig.call(
            "start",
            json!({ "id": "p", "deviceId": "null", "tracks": [{ "path": a, "output": 0 }] }),
        )
        .unwrap();
        let plays = StreamOptions {
            input: false,
            ..Default::default()
        };
        let callbacks = |rig: &Rig| {
            rig.engine
                .stream("null", &plays)
                .expect("open")
                .stats
                .callbacks
                .load(Ordering::Relaxed)
        };
        std::thread::sleep(Duration::from_millis(100));
        let before = callbacks(&rig);
        assert!(before > 0);
        let moved = rig
            .call("update", json!({ "id": "p", "seekFrame": 240_000 }))
            .unwrap();
        let moved = moved["positionFrame"].as_u64().unwrap();
        assert!((240_000..244_800).contains(&moved), "{moved}");
        assert!(
            callbacks(&rig) >= before,
            "the same stream runs on: a reopened one counts from 0"
        );
        std::fs::remove_file(&a).unwrap();
        let error = rig
            .call("update", json!({ "id": "p", "seekFrame": 0 }))
            .unwrap_err();
        assert!(error.message.contains("a.wav"), "{}", error.message);
        let at = rig.call("status", json!({})).unwrap()["players"][0]["positionFrame"]
            .as_u64()
            .unwrap();
        assert!(at >= 240_000, "{at}");
        wait_for(|| {
            rig.call("status", json!({})).unwrap()["players"][0]["positionFrame"]
                .as_u64()
                .unwrap()
                > at
        });
    }

    #[test]
    fn refuses_a_rate_the_tracks_are_not_at_and_opens_nothing() {
        let mut rig = Rig::new("rate");
        let a = rig.wav("a.wav", 4_800, 0.1);
        let error = rig
            .call(
                "start",
                json!({ "id": "p", "deviceId": "null", "tracks": [{ "path": a, "output": 0 }], "sampleRate": 44_100 }),
            )
            .unwrap_err();
        assert!(error.message.contains("48000 Hz"), "{}", error.message);
        assert!(rig.engine.is_idle());
        assert!(rig.play.players.is_empty());
    }

    #[test]
    fn refuses_an_output_the_device_does_not_have_and_leaves_it_closed() {
        let mut rig = Rig::new("refused");
        let a = rig.wav("a.wav", 4_800, 0.1);
        let error = rig
            .call(
                "start",
                json!({ "id": "p", "deviceId": "null", "tracks": [{ "path": a, "output": 40 }] }),
            )
            .unwrap_err();
        assert!(error.message.contains("no output 41"), "{}", error.message);
        assert!(rig.engine.is_idle());
    }
}
