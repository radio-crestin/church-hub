//! `broadcast.*` end to end, on the practice mixer's card: the mix runs, meters, follows the console, takes a
//! values-only change and a rebuild without stopping, explains a channel and records a point.

use crate::out::capture::Lines;
use crate::serve::{reply_to as request, Server};
use audio_io::WavReader;
use serde_json::{json, Value};
use std::sync::Mutex;
use std::time::{Duration, Instant};

/// One live mix at a time: the monitor point is published process-wide.
pub(super) static LIVE: Mutex<()> = Mutex::new(());

fn setup(extra: bool) -> Value {
    let mut channels = vec![
        json!({ "name": "Kick", "source": 1, "follow": "console",
                "inserts": [{ "id": "comp", "effect": "vocal-opto" }] }),
        json!({ "name": "Voice", "source": 9, "follow": "alwaysOn" }),
    ];
    if extra {
        channels.push(
            json!({ "name": "Room", "source": 25, "follow": "alwaysOn", "strip": { "group": 3 } }),
        );
    }
    json!({ "channels": channels, "output": { "target": "none" } })
}

/// Sends a request and waits until this many monitors ended by themselves. A monitor may end before the request is
/// answered, and `request` drops what comes before its reply.
fn monitors_ended_by(
    mut asked: Value,
    count: usize,
    server: &mut Server,
    lines: &Lines,
) -> Vec<Value> {
    asked["id"] = json!(2);
    server.line(&asked.to_string());
    let mut ended = Vec::new();
    let until = Instant::now() + Duration::from_secs(10);
    while ended.len() < count {
        assert!(Instant::now() < until, "ended: {ended:?}");
        std::thread::sleep(Duration::from_millis(20));
        server.tick();
        let said = lines.take().into_iter();
        ended.extend(said.filter(|l| l["event"] == "monitor.ended"));
    }
    ended
}

fn status(server: &mut Server, lines: &Lines) -> Value {
    request(server, lines, "broadcast.status", json!({}))["result"].clone()
}

#[test]
fn mixes_the_practice_card_live_and_changes_without_stopping() {
    let _live = LIVE.lock().unwrap_or_else(|e| e.into_inner());
    let lines = Lines::default();
    let mut server = Server::new(lines.out(), crate::modules::all());
    let started = request(
        &mut server,
        &lines,
        "broadcast.start",
        json!({ "deviceId": "practice", "config": setup(false) }),
    );
    assert_eq!(started["result"]["sampleRate"], 48_000, "{started}");
    let first = status(&mut server, &lines);
    assert!(
        first["loudness"]["truePeakDbtp"].as_f64().unwrap() < -0.5,
        "nothing measured yet is silence, not full scale: {first}"
    );
    std::thread::sleep(Duration::from_millis(800));

    let s = status(&mut server, &lines);
    assert_eq!(s["running"], true, "{s}");
    assert!(
        s["channels"][1]["peakInDb"].as_f64().unwrap() > -40.0,
        "the practice voice is heard: {s}"
    );
    assert!(
        s["buses"].as_array().unwrap().last().unwrap()["peakOutDb"][0]
            .as_f64()
            .unwrap()
            > -60.0,
        "{s}"
    );
    assert!(
        s["loudness"]["momentaryLufs"].as_f64().unwrap() > -60.0,
        "{s}"
    );
    let inserts = s["inserts"].as_array().unwrap();
    assert_eq!(
        inserts.last().unwrap()["id"],
        "safety",
        "the master ends with the safety limiter"
    );
    assert_eq!(
        s["channels"][0]["onAir"], true,
        "an unknown console state counts as open"
    );

    // The console closes input 1: that channel goes off air, the other stays.
    request(
        &mut server,
        &lines,
        "broadcast.console",
        json!({ "states": [{ "source": 1, "open": false }] }),
    );
    let s = status(&mut server, &lines);
    assert_eq!(
        (
            s["channels"][0]["onAir"].clone(),
            s["channels"][1]["onAir"].clone()
        ),
        (json!(false), json!(true))
    );
    let why = request(
        &mut server,
        &lines,
        "broadcast.diagnose",
        json!({ "channel": 0 }),
    );
    let steps = why["result"]["steps"].to_string();
    assert!(
        steps.contains("closed there") && steps.contains("Off air"),
        "{steps}"
    );

    // Meters come as events while asked for.
    request(
        &mut server,
        &lines,
        "broadcast.meters",
        json!({ "on": true }),
    );
    std::thread::sleep(Duration::from_millis(200));
    let meters = lines
        .take()
        .into_iter()
        .filter(|l| l["event"] == "broadcast.meters")
        .count();
    assert!(meters >= 2, "{meters} meter events in 200 ms");
    request(
        &mut server,
        &lines,
        "broadcast.meters",
        json!({ "on": false }),
    );

    // A fader move is a values-only change; a new channel rebuilds the graph and swaps it in.
    let mut moved = setup(false);
    moved["channels"][1]["strip"] = json!({ "faderDb": -6.0 });
    let applied = request(
        &mut server,
        &lines,
        "broadcast.apply",
        json!({ "config": moved }),
    );
    assert_eq!(applied["result"]["rebuilt"], false, "{applied}");
    let applied = request(
        &mut server,
        &lines,
        "broadcast.apply",
        json!({ "config": setup(true) }),
    );
    assert_eq!(applied["result"]["rebuilt"], true, "{applied}");
    let s = status(&mut server, &lines);
    assert_eq!(s["channels"].as_array().unwrap().len(), 3, "{s}");
    assert_eq!(
        s["channels"][0]["onAir"], false,
        "the console's state outlives a rebuild"
    );

    // A point is recorded to a file, then its probe goes.
    let path =
        std::env::temp_dir().join(format!("church-hub-broadcast-{}.wav", std::process::id()));
    let recorded = request(
        &mut server,
        &lines,
        "broadcast.record",
        json!({ "node": { "kind": "master" }, "seconds": 1.0, "path": path }),
    );
    assert!(
        recorded["result"]["seconds"].as_f64().unwrap() >= 0.99,
        "{recorded}"
    );
    let reader = WavReader::open(&path).unwrap();
    assert_eq!(reader.channels(), 2);
    let _ = std::fs::remove_file(&path);

    request(&mut server, &lines, "broadcast.stop", json!({}));
    assert_eq!(status(&mut server, &lines)["running"], false);
}

#[test]
fn refuses_a_setup_that_names_an_input_the_card_lacks() {
    let _live = LIVE.lock().unwrap_or_else(|e| e.into_inner());
    let lines = Lines::default();
    let mut server = Server::new(lines.out(), crate::modules::all());
    let config =
        json!({ "channels": [{ "name": "Far", "source": 40 }], "output": { "target": "none" } });
    let refused = request(
        &mut server,
        &lines,
        "broadcast.start",
        json!({ "deviceId": "practice", "config": config }),
    );
    assert!(
        refused["error"].to_string().contains("input 40"),
        "{refused}"
    );
}

#[test]
fn checks_a_setup_while_stopped() {
    let lines = Lines::default();
    let mut server = Server::new(lines.out(), crate::modules::all());
    let ok = request(
        &mut server,
        &lines,
        "broadcast.validate",
        json!({ "config": setup(true) }),
    );
    assert_eq!(ok["result"], json!({}), "{ok}");
    let twice = json!({ "channels": [{ "name": "A", "source": 1 }, { "name": "A", "source": 2 }] });
    let refused = request(
        &mut server,
        &lines,
        "broadcast.validate",
        json!({ "config": twice }),
    );
    assert!(
        refused["error"].to_string().contains("Two channels"),
        "{refused}"
    );
}

#[test]
fn listens_for_content_when_detection_is_on_and_stops_when_it_goes_off() {
    let _live = LIVE.lock().unwrap_or_else(|e| e.into_inner());
    let lines = Lines::default();
    let mut server = Server::new(lines.out(), crate::modules::all());
    let mut config = setup(true);
    config["detect"] = json!({ "enabled": true, "speech": ["Voice"], "room": ["Room"] });
    let started = request(
        &mut server,
        &lines,
        "broadcast.start",
        json!({ "deviceId": "practice", "config": config }),
    );
    assert!(started["result"].is_object(), "{started}");
    std::thread::sleep(Duration::from_millis(2_300));
    let content = status(&mut server, &lines)["content"].clone();
    assert_eq!(content["enabled"], true, "{content}");
    assert_eq!(
        content["warmingUp"], true,
        "a minute of listening first: {content}"
    );
    assert_eq!(
        content["bestRoom"], "Room",
        "a 2 s window was heard: {content}"
    );

    config["detect"]["enabled"] = json!(false);
    let applied = request(
        &mut server,
        &lines,
        "broadcast.apply",
        json!({ "config": config }),
    );
    assert_eq!(applied["result"]["rebuilt"], false, "{applied}");
    let content = status(&mut server, &lines)["content"].clone();
    assert_eq!(content["enabled"], false, "{content}");
    assert_eq!(content["bestRoom"], Value::Null, "{content}");
    request(&mut server, &lines, "broadcast.stop", json!({}));
}

#[test]
fn the_monitor_hears_the_broadcast_mix_until_it_stops() {
    let _live = LIVE.lock().unwrap_or_else(|e| e.into_inner());
    let lines = Lines::default();
    let mut server = Server::new(lines.out(), crate::modules::all());
    let refused = request(
        &mut server,
        &lines,
        "monitor.start",
        json!({ "source": "broadcast" }),
    );
    assert!(
        refused["error"].to_string().contains("isn't running"),
        "{refused}"
    );
    request(
        &mut server,
        &lines,
        "broadcast.start",
        json!({ "deviceId": "practice", "config": setup(false) }),
    );
    let started = request(
        &mut server,
        &lines,
        "monitor.start",
        json!({ "source": "broadcast" }),
    );
    assert_eq!(started["result"]["channels"], 2, "{started}");
    let id = started["result"]["id"].clone();
    std::thread::sleep(Duration::from_millis(300));
    let packets = lines
        .take()
        .into_iter()
        .filter(|l| l["event"] == "monitor.packet" && l["id"] == id)
        .count();
    assert!(packets >= 10, "{packets} packets in 300 ms");
    let listed = request(&mut server, &lines, "monitor.list", json!({}));
    assert_eq!(
        listed["result"]["monitors"][0]["deviceId"],
        Value::Null,
        "{listed}"
    );

    let stop = json!({ "action": "broadcast.stop", "args": {} });
    let ended = monitors_ended_by(stop, 1, &mut server, &lines);
    assert_eq!(ended[0]["reason"], "sourceStopped", "{ended:?}");
    request(&mut server, &lines, "monitor.stop", json!({ "id": id }));
}

/// The bundled ffmpeg `bun run build:audio` (or the release) put next to the sidecars, if it's there.
fn bundled_ffmpeg() -> Option<std::path::PathBuf> {
    let bin = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../bin");
    std::fs::read_dir(bin)
        .ok()?
        .filter_map(Result::ok)
        .map(|e| e.path())
        .find(|p| {
            p.file_name()
                .is_some_and(|n| n.to_string_lossy().starts_with("church-hub-ffmpeg-"))
        })
}

/// A port free for TCP (OBS's feed) and UDP (the relay's).
fn free_port() -> u16 {
    loop {
        let probe = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = probe.local_addr().unwrap().port();
        if std::net::UdpSocket::bind(("127.0.0.1", port)).is_ok() {
            return port;
        }
    }
}

/// Reads a feed as OBS or the relay would and keeps `seconds` of it as a WAV; its peak in dBFS.
fn call_feed(ffmpeg: &std::path::Path, url: &str, seconds: u32, path: &std::path::Path) -> f64 {
    let status = std::process::Command::new(ffmpeg)
        .args([
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            url,
            "-t",
            &seconds.to_string(),
            "-ac",
            "2",
        ])
        .arg(path)
        .stdin(std::process::Stdio::null())
        .status()
        .unwrap();
    assert!(status.success(), "the caller got the feed");
    let mut reader = WavReader::open(path).unwrap();
    let mut samples = Vec::new();
    reader.read(reader.frames() as usize, &mut samples).unwrap();
    let peak = samples.iter().fold(0.0f32, |m, s| m.max(s.abs()));
    20.0 * f64::from(peak.max(1e-9)).log10()
}

#[test]
fn feeds_obs_and_the_relay_and_switches_to_the_backup_by_hand() {
    let _live = LIVE.lock().unwrap_or_else(|e| e.into_inner());
    let Some(ffmpeg) = bundled_ffmpeg() else {
        eprintln!("no bundled ffmpeg in app/tauri/bin: skipped (run `bun run build:audio` in app/apps/server)");
        return;
    };
    std::env::set_var("CHURCH_HUB_TEST_MIXING_HOOKS", "true");
    let lines = Lines::default();
    let mut server = Server::new(lines.out(), crate::modules::all());
    let port = free_port();
    let mut config = setup(false);
    config["output"] = json!({ "target": "obs", "port": port, "backup": [25, 26] });
    let started = request(
        &mut server,
        &lines,
        "broadcast.start",
        json!({ "deviceId": "practice", "config": config, "ffmpegPath": ffmpeg }),
    );
    assert_eq!(started["result"]["sampleRate"], 48_000, "{started}");
    std::thread::sleep(Duration::from_millis(500));

    let dir = std::env::temp_dir();
    let wav = |name: &str| {
        dir.join(format!(
            "church-hub-broadcast-{}-{name}.wav",
            std::process::id()
        ))
    };
    let obs = format!("http://127.0.0.1:{port}/mix.wav");
    assert!(
        call_feed(&ffmpeg, &obs, 1, &wav("mix")) > -40.0,
        "OBS gets the band"
    );
    let before = status(&mut server, &lines)["output"].clone();
    assert!(before["feed"]["firstSoundAtMs"].is_f64(), "{before}");
    assert!(before["cardPpm"].is_f64(), "{before}");
    assert!(
        before["cardAheadMs"].as_f64().unwrap().abs() < 30.0,
        "{before}"
    );

    let held = request(
        &mut server,
        &lines,
        "broadcast.onAir",
        json!({ "onAir": "backup" }),
    );
    assert_eq!(held["result"]["mode"], "backup", "{held}");
    std::thread::sleep(Duration::from_millis(300));
    let output = status(&mut server, &lines)["output"].clone();
    assert_eq!(
        (output["leg"].clone(), output["failovers"].clone()),
        (json!("backup"), before["failovers"].clone()),
        "by hand is no failover: {output}"
    );
    assert!(
        call_feed(&ffmpeg, &obs, 1, &wav("backup")) > -60.0,
        "the same feed carries the room"
    );
    request(
        &mut server,
        &lines,
        "broadcast.onAir",
        json!({ "onAir": "mix" }),
    );

    config["output"]["target"] = json!("relay");
    let applied = request(
        &mut server,
        &lines,
        "broadcast.apply",
        json!({ "config": config }),
    );
    assert!(applied.get("error").is_none(), "{applied}");
    let relay = format!("srt://127.0.0.1:{port}?mode=caller&latency=120000");
    std::thread::sleep(Duration::from_millis(1_000));
    assert!(
        call_feed(&ffmpeg, &relay, 1, &wav("relay")) > -40.0,
        "the relay gets the band"
    );
    // A feed whose ffmpeg dies comes back by itself.
    let dropped = request(&mut server, &lines, "broadcast.testFeedDrop", json!({}));
    assert!(dropped.get("error").is_none(), "{dropped}");
    std::thread::sleep(Duration::from_millis(1_500));
    let output = status(&mut server, &lines)["output"].clone();
    assert!(
        output["feed"]["restarts"].as_u64().unwrap() >= 1,
        "{output}"
    );
    assert!(
        call_feed(&ffmpeg, &relay, 1, &wav("again")) > -40.0,
        "the relay's feed is back"
    );

    request(&mut server, &lines, "broadcast.stop", json!({}));
    for name in ["mix", "backup", "relay", "again"] {
        let _ = std::fs::remove_file(wav(name));
    }
}

#[test]
fn a_monitor_plays_one_part_of_the_mix_until_it_is_gone() {
    let _live = LIVE.lock().unwrap_or_else(|e| e.into_inner());
    let lines = Lines::default();
    let mut server = Server::new(lines.out(), crate::modules::all());
    let config = setup(true);
    request(
        &mut server,
        &lines,
        "broadcast.start",
        json!({ "deviceId": "practice", "config": config }),
    );
    let part = |kind: &str, index: u8| json!({ "source": "broadcast", "node": { "kind": kind, "index": index } });
    for (args, why) in [
        (part("channel", 3), "no channel 4: it has 3"),
        (part("group", 200), "no group 201"),
        (part("master", 0), "a channel, a group or an effects bus"),
        (
            json!({ "deviceId": "null", "channels": [1], "node": { "kind": "group", "index": 0 } }),
            "`source: \\\"broadcast\\\"`",
        ),
    ] {
        let refused = request(&mut server, &lines, "monitor.start", args);
        assert_eq!(refused["error"]["code"], "bad_request", "{refused}");
        assert!(refused["error"].to_string().contains(why), "{refused}");
    }

    // Eight on the voice and one on the room, beside the whole mix.
    let mut parts = vec![part("channel", 1); 8];
    parts.push(part("channel", 2));
    parts.push(json!({ "source": "broadcast" }));
    let ids: Vec<Value> = parts
        .into_iter()
        .map(|args| {
            let started = request(&mut server, &lines, "monitor.start", args);
            assert_eq!(started["result"]["channels"], 2, "{started}");
            started["result"]["id"].clone()
        })
        .collect();
    let playing = |lines: &Lines| {
        lines.take();
        std::thread::sleep(Duration::from_millis(400));
        let heard = lines.take();
        let plays = |id: &&Value| {
            let theirs = |l: &&Value| l["event"] == "monitor.packet" && l["id"] == **id;
            heard.iter().filter(theirs).count() >= 5
        };
        ids.iter().filter(plays).cloned().collect::<Vec<_>>()
    };
    assert_eq!(playing(&lines), ids);

    // The voice moves up a place: whoever hears it still does. Then it goes, and only they stop.
    let mut fewer = config.clone();
    fewer["channels"].as_array_mut().unwrap().remove(0);
    let args = json!({ "config": fewer });
    let applied = request(&mut server, &lines, "broadcast.apply", args);
    assert_eq!(applied["result"]["rebuilt"], true, "{applied}");
    assert_eq!(playing(&lines), ids);
    fewer["channels"].as_array_mut().unwrap().remove(0);
    let apply = json!({ "action": "broadcast.apply", "args": { "config": fewer } });
    let mut ended = monitors_ended_by(apply, 8, &mut server, &lines);
    ended.sort_by_key(|l| l["id"].as_u64());
    for (l, id) in ended.iter().zip(&ids) {
        assert_eq!((&l["id"], &l["reason"]), (id, &json!("sourceStopped")));
    }
    assert_eq!(playing(&lines), ids[8..]);
    request(&mut server, &lines, "broadcast.stop", json!({}));
}
