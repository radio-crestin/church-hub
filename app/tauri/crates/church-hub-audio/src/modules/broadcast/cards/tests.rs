//! A mix of several cards end to end, on test cards (`CHURCH_HUB_TEST_CARDS`): cards join and leave without a gap in
//! the other channels, one that is unplugged goes silent and comes back, and the console speaks for its own card only.

use super::super::tests::LIVE;
use crate::out::capture::Lines;
use crate::serve::Server;
use audio_io::WavReader;
use serde_json::{json, Value};
use std::f64::consts::TAU;
use std::path::{Path, PathBuf};
use std::sync::MutexGuard;
use std::time::{Duration, Instant};

struct Mix {
    server: Server,
    lines: Lines,
    /// Lines nobody asked about yet.
    unread: Vec<Value>,
    asked: u64,
    _live: MutexGuard<'static, ()>,
}

impl Mix {
    /// Nothing runs yet; `cards` are plugged in.
    fn new(cards: Value) -> Self {
        let live = LIVE.lock().unwrap_or_else(|e| e.into_inner());
        std::env::set_var("CHURCH_HUB_TEST_CARDS", temp("cards.json"));
        plug(cards);
        let lines = Lines::default();
        Self {
            server: Server::new(lines.out(), crate::modules::all()),
            lines,
            unread: Vec::new(),
            asked: 0,
            _live: live,
        }
    }

    fn ask(&mut self, action: &str, args: Value) -> Value {
        let id = self.send(action, args);
        self.reply(id)
    }

    /// Asks without waiting for the answer, which `reply` gives.
    fn send(&mut self, action: &str, args: Value) -> u64 {
        self.asked += 1;
        let line = json!({ "id": self.asked, "action": action, "args": args });
        self.server.line(&line.to_string());
        self.asked
    }

    fn reply(&mut self, id: u64) -> Value {
        let until = Instant::now() + Duration::from_secs(20);
        loop {
            self.unread.extend(self.lines.take());
            if let Some(at) = self.unread.iter().position(|l| l["id"] == id) {
                return self.unread.remove(at);
            }
            assert!(Instant::now() < until, "no reply to request {id}");
            self.wait(10);
        }
    }

    fn start(&mut self, device: &str, channels: Value, cards: Value) -> Value {
        let config = setup(channels);
        self.ask(
            "broadcast.start",
            json!({ "deviceId": device, "config": config, "cards": cards, "bufferFrames": 512 }),
        )
    }

    fn apply(&mut self, channels: Value, cards: Value) -> Value {
        let config = setup(channels);
        self.ask(
            "broadcast.apply",
            json!({ "config": config, "cards": cards }),
        )
    }

    fn status(&mut self) -> Value {
        self.ask("broadcast.status", json!({}))["result"].clone()
    }

    /// The status once `what` holds of it.
    fn status_when(&mut self, what: impl Fn(&Value) -> bool) -> Value {
        let until = Instant::now() + Duration::from_secs(15);
        loop {
            let s = self.status();
            if what(&s) {
                return s;
            }
            assert!(Instant::now() < until, "timed out: {s}");
            self.wait(50);
        }
    }

    fn wait(&mut self, ms: u64) {
        let until = Instant::now() + Duration::from_millis(ms);
        while Instant::now() < until {
            std::thread::sleep(Duration::from_millis(10));
            self.server.tick();
        }
    }
}

fn temp(name: &str) -> PathBuf {
    std::env::temp_dir().join(format!("church-hub-mix-{}-{name}", std::process::id()))
}

/// Plugs these cards in, and no others. Renamed into place, as a running card reads the file meanwhile.
fn plug(cards: Value) {
    let half = temp("cards.half");
    std::fs::write(&half, cards.to_string()).unwrap();
    std::fs::rename(half, temp("cards.json")).unwrap();
}

fn setup(channels: Value) -> Value {
    json!({ "channels": channels, "output": { "target": "none" } })
}

fn state(status: &Value, card: usize) -> &str {
    status["cards"][card]["state"].as_str().unwrap()
}

fn peak(status: &Value, channel: usize) -> f64 {
    status["channels"][channel]["peakInDb"].as_f64().unwrap()
}

/// The largest step in the file's left channel that a steady sine of `hz` hasn't: what a gap or a click leaves.
fn roughest(path: &Path, hz: f64) -> f64 {
    let mut reader = WavReader::open(path).unwrap();
    let channels = usize::from(reader.channels());
    let mut sound = Vec::new();
    while reader.read(4_096, &mut sound).unwrap() > 0 {}
    let left: Vec<f64> = sound
        .iter()
        .step_by(channels)
        .map(|&s| f64::from(s))
        .collect();
    assert!(left.len() > 48_000, "{} frames", left.len());
    let turn = 2.0 * (TAU * hz / 48_000.0).cos();
    left.windows(3)
        .map(|w| (w[0] - turn * w[1] + w[2]).abs())
        .fold(0.0, f64::max)
}

/// How often the card's sound came too late so far.
fn late(status: &Value) -> u64 {
    status["cards"][1]["underruns"].as_u64().unwrap()
}

#[test]
fn cards_join_and_leave_without_a_gap_in_the_other_channels() {
    let silent = |id: &str| json!({ "id": id, "inputs": 2, "db": -140 });
    let tone = |id: &str, ppm: f64| json!({ "id": id, "hz": 440, "db": -12, "ppm": ppm });
    // Which card plays the tone that must go on: the mix's own, then an extra one.
    let own = json!([tone("desk", 0.0), silent("mic"), silent("line")]);
    let extra = json!([silent("desk"), tone("mic", 150.0), silent("line")]);
    for cards in [own, extra] {
        let mut mix = Mix::new(cards);
        // A computer too busy to run the test cards in time says nothing about joining: once more then.
        let step = (0..5).find_map(|_| step_while_a_card_joins_and_leaves(&mut mix));
        let step = step.expect("this computer is too busy to tell");
        assert!(step < 1e-5, "a step of {step}");
    }
}

/// The roughest step in the mix while a third card joins and leaves; none if the second one's sound came late, or the
/// recording lost some.
fn step_while_a_card_joins_and_leaves(mix: &mut Mix) -> Option<f64> {
    let desk = json!({ "name": "Desk", "source": 1, "follow": "alwaysOn" });
    let mic = json!({ "name": "Mic", "card": 1, "source": 1 });
    let line = json!({ "name": "Line", "card": 2, "source": 2 });
    let one = json!([{ "deviceId": "test:mic" }]);
    let two = json!([{ "deviceId": "test:mic" }, { "deviceId": "test:line" }]);
    let started = mix.start("test:desk", json!([desk, mic]), one.clone());
    assert!(started["result"].is_object(), "{started}");
    mix.wait(1_500);
    let before = late(&mix.status());

    let path = temp("join.wav");
    let record = json!({ "node": { "kind": "master" }, "seconds": 4.0, "path": path });
    let recording = mix.send("broadcast.record", record);
    mix.wait(400);
    let joined = mix.apply(json!([desk, mic, line]), two);
    assert_eq!(joined["result"]["rebuilt"], true, "{joined}");
    let s = mix.status_when(|s| state(s, 2) == "running");
    assert_eq!(state(&s, 1), "running", "{s}");
    mix.wait(400);
    let left = mix.apply(json!([desk, mic]), one);
    assert_eq!(left["result"]["rebuilt"], true, "{left}");
    let s = mix.status();
    assert_eq!(s["cards"].as_array().unwrap().len(), 2, "{s}");

    let recorded = mix.reply(recording);
    let whole = recorded["result"]["droppedBlocks"] == 0;
    let after = late(&mix.status());
    mix.ask("broadcast.stop", json!({}));
    let step = roughest(&path, 440.0);
    let _ = std::fs::remove_file(&path);
    (whole && before == after).then_some(step)
}

#[test]
fn a_card_that_is_unplugged_goes_silent_and_comes_back() {
    let mic = |inputs: u8, unplugged: bool| json!([{ "id": "mic", "name": "USB mic", "inputs": inputs, "unplugged": unplugged }]);
    let mut mix = Mix::new(mic(2, false));
    let started = mix.start(
        "practice",
        json!([
            { "name": "Voice", "source": 9, "follow": "alwaysOn" },
            { "name": "Mic", "card": 1, "source": 1 },
            { "name": "Second", "card": 1, "source": 2 },
        ]),
        json!([{ "deviceId": "test:mic" }]),
    );
    assert!(started["result"].is_object(), "{started}");
    mix.status_when(|s| peak(s, 1) > -13.0 && peak(s, 2) > -13.0);

    plug(mic(2, true));
    let s = mix.status_when(|s| state(s, 1) == "lost");
    assert_eq!((&s["running"], state(&s, 0)), (&json!(true), "running"));
    assert!(
        s["cards"][1]["error"].to_string().contains("unplugged"),
        "{s}"
    );
    mix.status_when(|s| peak(s, 1) < -80.0 && peak(s, 0) > -40.0);

    // Back with one input: what takes the other stays silent, and that is said.
    plug(mic(1, false));
    let s = mix.status_when(|s| state(s, 1) == "running" && peak(s, 1) > -13.0);
    assert!(peak(&s, 2) < -80.0, "{s}");
    assert!(s["cards"][1]["error"].to_string().contains("Second"), "{s}");
    mix.ask("broadcast.stop", json!({}));
}

#[test]
fn the_console_opens_and_closes_the_channels_of_its_own_card_only() {
    let mut mix = Mix::new(json!([{ "id": "line", "inputs": 3 }]));
    let started = mix.start(
        "practice",
        json!([
            { "name": "Desk", "source": 3, "follow": "console" },
            { "name": "Line", "card": 1, "source": 3, "follow": "console" },
        ]),
        json!([{ "deviceId": "test:line" }]),
    );
    assert!(started["result"].is_object(), "{started}");
    for open in [false, true] {
        let states = json!({ "states": [{ "source": 3, "open": open }] });
        mix.ask("broadcast.console", states);
        let s = mix.status();
        assert_eq!(s["channels"][0]["onAir"], open, "{s}");
        assert_eq!(s["channels"][1]["onAir"], true, "{s}");
    }
    mix.ask("broadcast.stop", json!({}));
}

#[test]
fn refuses_cards_that_cannot_be_and_goes_on_without_one_that_is_not_there() {
    let mut mix = Mix::new(json!([{ "id": "mic" }]));
    let voice = json!({ "name": "Voice", "source": 9 });
    let on =
        |card: u8, source: u8| json!([voice, { "name": "Mic", "card": card, "source": source }]);
    let mic = json!({ "deviceId": "test:mic" });
    for (channels, cards, why) in [
        (on(1, 1), json!([mic, mic]), "twice"),
        (on(1, 1), json!([{ "deviceId": "practice" }]), "twice"),
        (on(2, 1), json!([mic]), "is on card 2"),
        (on(1, 2), json!([mic]), "takes its input 2"),
    ] {
        let refused = mix.start("practice", channels, cards);
        assert!(refused["error"].to_string().contains(why), "{refused}");
    }

    // One not chosen yet, and one that isn't plugged in.
    let channels = json!([voice, { "name": "A", "card": 1, "source": 1 }, { "name": "B", "card": 2, "source": 7 }]);
    let cards = json!([{ "deviceId": null }, { "deviceId": "test:gone" }]);
    let started = mix.start("practice", channels, cards);
    assert!(started["result"].is_object(), "{started}");
    let s = mix.status_when(|s| state(s, 2) == "lost" && peak(s, 0) > -40.0);
    assert_eq!((state(&s, 0), state(&s, 1)), ("running", "missing"), "{s}");
    mix.ask("broadcast.stop", json!({}));
}

#[test]
fn detection_hears_a_channel_on_another_card() {
    let room =
        |db: i32, unplugged: bool| json!([{ "id": "room", "db": db, "unplugged": unplugged }]);
    let mut mix = Mix::new(room(-60, false));
    let config = json!({
        "channels": [{ "name": "Voice", "source": 9 }, { "name": "Room", "card": 1, "source": 1 }],
        "detect": { "enabled": true, "speech": ["Voice"], "room": ["Room"] },
        "output": { "target": "none" },
    });
    let cards = json!([{ "deviceId": "test:room" }]);
    let args = json!({ "deviceId": "practice", "config": config, "cards": cards });
    let started = mix.ask("broadcast.start", args);
    assert!(started["result"].is_object(), "{started}");
    mix.status_when(|s| s["content"]["bestRoom"] == "Room");
    mix.wait(2_500);

    // Louder once it is back: it stands out from its own quiet level.
    plug(room(-60, true));
    mix.status_when(|s| state(s, 1) == "lost");
    plug(room(-20, false));
    mix.status_when(|s| s["content"]["scores"]["room"].as_f64() > Some(20.0));
    mix.ask("broadcast.stop", json!({}));
}
