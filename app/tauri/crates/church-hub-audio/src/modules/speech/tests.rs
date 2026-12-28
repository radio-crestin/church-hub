//! `speech.*` on the practice mixer's card, whose band the microphone hears, and on the silent one.

use super::ear::PIECE_FRAMES;
use super::voice::SAID_RATE;
use super::*;
use crate::engine::Engine;
use crate::out::capture::Lines;
use base64::engine::general_purpose::STANDARD;
use std::time::{Duration, Instant};

struct Bench {
    speech: Speech,
    engine: Engine,
    lines: Lines,
}

impl Bench {
    fn new() -> Self {
        Self {
            speech: Speech::default(),
            engine: Engine::default(),
            lines: Lines::default(),
        }
    }

    fn ask(&mut self, action: &str, args: Value) -> Result<Value, Failure> {
        let out = self.lines.out();
        let mut ctx = Ctx::for_request(&mut self.engine, &out, json!(1));
        self.speech.handle(action, args, &mut ctx)
    }

    /// The samples of the next `pieces` of what was heard.
    fn heard(&self, pieces: usize) -> Vec<i16> {
        let until = Instant::now() + Duration::from_secs(5);
        let mut heard = Vec::new();
        while heard.len() < pieces * PIECE_FRAMES {
            assert!(Instant::now() < until, "{} samples heard", heard.len());
            std::thread::sleep(Duration::from_millis(10));
            for line in self.lines.take() {
                assert_eq!(line["event"], "speech.heard", "{line}");
                let bytes = STANDARD.decode(line["data"].as_str().unwrap()).unwrap();
                assert_eq!(bytes.len(), 2 * PIECE_FRAMES);
                heard.extend(
                    bytes
                        .as_chunks::<2>()
                        .0
                        .iter()
                        .map(|s| i16::from_le_bytes(*s)),
                );
            }
        }
        heard
    }
}

#[test]
fn hears_the_microphone_until_stopped() {
    let mut bench = Bench::new();
    let started = bench
        .ask("start", json!({ "inputDeviceId": "practice" }))
        .unwrap();
    assert_eq!(
        started,
        json!({ "inputDeviceId": "practice", "outputDeviceId": null })
    );
    let began = Instant::now();
    // The kick drum, twice a bar: some of a second is loud.
    let heard = bench.heard(25);
    assert!(heard.iter().any(|s| s.abs() > 2_000), "silence");
    let took = began.elapsed().as_secs_f64();
    assert!(
        (0.8..1.5).contains(&took),
        "a second of sound took {took} s"
    );

    bench.ask("stop", json!({})).unwrap();
    assert!(bench.engine.is_idle());
    bench.lines.take();
    std::thread::sleep(Duration::from_millis(60));
    assert!(bench.lines.take().is_empty(), "heard after it stopped");
}

#[test]
fn plays_what_is_said_on_both_sides_at_the_cards_rate() {
    let mut bench = Bench::new();
    bench
        .ask(
            "start",
            json!({ "inputDeviceId": "null", "outputDeviceId": "practice", "plays": true }),
        )
        .unwrap();
    let (tap, mut played) = Tap::new(vec![0, 1], TapSource::Output, RING_FRAMES);
    let playing = StreamOptions {
        input: false,
        ..Default::default()
    };
    bench
        .engine
        .add_node("practice", &playing, Box::new(tap))
        .unwrap();
    let card_rate = bench.engine.rate("practice").unwrap();

    // Half a second of 1 kHz, all at once, as an engine sends it.
    let tone: Vec<u8> = (0..SAID_RATE / 2)
        .map(|i| (i as f32 / SAID_RATE as f32 * 1_000.0 * std::f32::consts::TAU).sin())
        .flat_map(|s| ((s * 16_000.0) as i16).to_le_bytes())
        .collect();
    for part in tone.chunks(9_600) {
        bench
            .ask("say", json!({ "data": STANDARD.encode(part) }))
            .unwrap();
    }
    let (until, mut heard) = (Instant::now() + Duration::from_secs(5), Vec::new());
    let loud = |heard: &[f32]| heard.chunks(2).filter(|f| f[0].abs() > 0.01).count();
    while loud(&heard) < (card_rate as usize / 2) * 9 / 10 {
        assert!(Instant::now() < until, "{} loud frames", loud(&heard));
        std::thread::sleep(Duration::from_millis(10));
        played.read_into(&mut heard);
    }
    assert!(heard.chunks(2).all(|f| f[0] == f[1]), "both sides");
    let rises = heard
        .chunks(2)
        .zip(heard.chunks(2).skip(1))
        .filter(|(a, b)| a[0] < 0.0 && b[0] >= 0.0)
        .count();
    assert!((440..=501).contains(&rises), "{rises} waves of 500");
}

#[test]
fn refuses_what_it_cannot_do_and_leaves_no_card_open() {
    let mut bench = Bench::new();
    assert!(bench.ask("say", json!({ "data": "" })).is_err());
    let no_card =
        json!({ "inputDeviceId": "null", "outputDeviceId": "no such card", "plays": true });
    assert!(bench.ask("start", no_card).is_err());
    assert!(bench.engine.is_idle(), "the microphone was closed again");

    bench
        .ask("start", json!({ "inputDeviceId": "null" }))
        .unwrap();
    assert!(bench
        .ask("start", json!({ "inputDeviceId": "null" }))
        .is_err());
    assert_eq!(
        bench
            .ask("say", json!({ "data": "AAAA" }))
            .unwrap_err()
            .code,
        "bad_request"
    );
}

/// As beside a virtual mixer that takes in the same card.
#[test]
fn speaks_on_a_card_that_is_open_for_recording_which_goes_on() {
    let mut bench = Bench::new();
    let (tap, mut recorded) = Tap::new(vec![0], TapSource::Input, RING_FRAMES);
    let recording = StreamOptions {
        output: false,
        ..Default::default()
    };
    let node = bench
        .engine
        .add_node("practice", &recording, Box::new(tap))
        .unwrap();
    for _ in 0..2 {
        bench
            .ask(
                "start",
                json!({ "inputDeviceId": "practice", "outputDeviceId": "practice", "plays": true }),
            )
            .unwrap();
        let session = bench.speech.session.as_ref().unwrap();
        for (card, node) in &session.nodes {
            let stream = bench.engine.stream_of(card, *node).unwrap();
            assert!(stream.info.output_channels > 0, "nothing would be heard");
        }
        bench.heard(3);
        bench.ask("stop", json!({})).unwrap();
        let mut frames = Vec::new();
        recorded.read_into(&mut frames);
        assert!(frames.len() > 3 * 1_600, "{} recorded", frames.len());
    }
    assert!(bench.engine.runs("practice", node), "the recording stopped");
    bench.engine.remove_node("practice", node).unwrap();
    assert!(bench.engine.is_idle());
}

#[test]
fn ends_when_one_of_its_cards_goes() {
    let mut bench = Bench::new();
    let start = json!({ "inputDeviceId": "practice", "outputDeviceId": "null", "plays": true });
    bench.ask("start", start.clone()).unwrap();
    let out = bench.lines.out();
    let mut ctx = Ctx::new(&mut bench.engine, &out);
    bench.speech.stream_lost("another", "gone", &mut ctx);
    // Another stream on its card, not the one it plays on.
    bench.speech.stream_lost("null", "gone", &mut ctx);
    let session = bench.speech.session.as_ref().expect("goes on");
    let speakers = session.nodes.iter().find(|(card, _)| card == "null");
    let (card, node) = speakers.expect("plays there");
    ctx.engine.remove_node(card, *node).unwrap();
    bench.speech.stream_lost("null", "gone", &mut ctx);
    assert!(bench.engine.is_idle(), "the other card is closed too");
    let ended = bench
        .lines
        .take()
        .into_iter()
        .find(|l| l["event"] == "speech.ended");
    assert_eq!(ended.expect("told")["reason"], "streamLost");
    bench.ask("start", start).unwrap();
}
