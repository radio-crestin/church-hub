//! `broadcast.*` end to end, on the practice mixer's card: the mix runs, meters, follows the console, takes a
//! values-only change and a rebuild without stopping, explains a channel and records a point.

use crate::out::capture::Lines;
use crate::serve::{reply_to as request, Server};
use audio_io::WavReader;
use serde_json::{json, Value};
use std::time::Duration;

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

fn status(server: &mut Server, lines: &Lines) -> Value {
    request(server, lines, "broadcast.status", json!({}))["result"].clone()
}

#[test]
fn mixes_the_practice_card_live_and_changes_without_stopping() {
    let lines = Lines::default();
    let mut server = Server::new(lines.out(), crate::modules::all());
    let started = request(
        &mut server,
        &lines,
        "broadcast.start",
        json!({ "deviceId": "practice", "config": setup(false) }),
    );
    assert_eq!(started["result"]["sampleRate"], 48_000, "{started}");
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
