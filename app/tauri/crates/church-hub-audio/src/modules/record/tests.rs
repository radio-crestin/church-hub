//! `record.*` end to end, on the practice mixer's card.

use super::drain::Drain;
use super::Shared;
use crate::out::capture::Lines;
use crate::serve::Server;
use audio_io::{Block, Node, Tap, TapSource, WavReader, WavWriter};
use serde_json::{json, Value};
use std::sync::atomic::Ordering;
use std::sync::{mpsc, Arc};
use std::time::{Duration, Instant};

fn request(server: &mut Server, lines: &Lines, action: &str, args: Value) -> Value {
    server.line(&json!({ "id": 1, "action": action, "args": args }).to_string());
    lines
        .take()
        .into_iter()
        .find(|l| l.get("event").is_none())
        .expect("a reply")
}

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

/// Longer than the tap's two seconds, on every input of the practice card, with the machine as busy as it is: the
/// drain keeps up and the disk's syncs only grow the backlog, so nothing is lost.
#[test]
fn thirty_seconds_of_32_inputs_drop_nothing() {
    let lines = Lines::default();
    let mut server = Server::new(lines.out(), crate::modules::all());
    let dir = temp_dir("long");
    let tracks: Vec<Value> = (0..32)
        .map(|i| json!({ "input": i, "path": dir.join(format!("{}.wav", i + 1)) }))
        .collect();
    let started = request(
        &mut server,
        &lines,
        "record.start",
        json!({ "id": "long", "deviceId": "practice", "tracks": tracks }),
    );
    assert_eq!(started["result"]["sampleRate"], 48_000, "{started}");
    let began = Instant::now();
    let mut levels = 0;
    while began.elapsed() < Duration::from_secs(30) {
        std::thread::sleep(Duration::from_millis(250));
        for line in lines.take() {
            if line["event"] == "record.levels" {
                assert_eq!(line["droppedFrames"], 0, "{line}");
                levels += 1;
            }
        }
        server.tick();
    }
    let status = request(&mut server, &lines, "record.status", json!({}));
    assert_eq!(
        status["result"]["recordings"][0]["droppedFrames"], 0,
        "{status}"
    );
    let stopped = request(&mut server, &lines, "record.stop", json!({ "id": "long" }));
    assert_eq!(stopped["result"]["droppedFrames"], 0, "{stopped}");
    let frames = stopped["result"]["frames"].as_u64().unwrap();
    // The practice card's clock may run late on a busy machine; that is time, not frames lost.
    assert!(frames > 20 * 48_000, "{stopped}");
    assert!(levels > 100, "{levels} levels events");
    for track in 1..=32 {
        let reader = WavReader::open(&dir.join(format!("{track}.wav"))).unwrap();
        assert_eq!(reader.frames(), frames, "track {track}");
    }
    let _ = std::fs::remove_dir_all(&dir);
}

/// Runs `blocks` blocks of 64 frames of two inputs through `tap`, as the audio thread does.
fn feed(tap: &mut Tap, blocks: usize) {
    let samples = [0.25f32; 64];
    let input: [&[f32]; 2] = [&samples, &samples];
    let mut output: [&mut [f32]; 0] = [];
    for n in 0..blocks {
        tap.process(&mut Block {
            input: &input,
            output: &mut output,
            frames: 64,
            sample_rate: 48_000,
            position: n as u64 * 64,
        });
    }
}

/// Drops forced at both ends: the drain kept off the CPU (the tap overflows) and the disk a minute behind (the
/// backlog is full). Both are counted, and nothing reaches the disk that didn't fit.
#[test]
fn frames_that_do_not_fit_are_dropped_and_counted() {
    let lines = Lines::default();
    let (mut tap, reader) = Tap::new(vec![0, 1], TapSource::Input, 1_000);
    let counters = reader.counters();
    feed(&mut tap, 20);
    assert_eq!(
        counters.dropped_frames(),
        1_280 - 1_000,
        "the tap held 1,000"
    );
    let shared = Arc::new(Shared::default());
    let (to_disk, backlog) = mpsc::channel();
    let drain = Drain {
        id: "forced".into(),
        reader,
        disk: to_disk,
        backlog_limit: 600,
        shared: shared.clone(),
        out: lines.out(),
        levels_every: Duration::ZERO,
        sample_rate: 48_000,
    };
    shared.stop.store(true, Ordering::Relaxed);
    drain.run();
    assert_eq!(shared.backlog_dropped.load(Ordering::Relaxed), 1_000);
    assert_eq!(shared.frames.load(Ordering::Relaxed), 0);
    assert!(backlog.try_recv().is_err(), "nothing queued past the limit");
}
