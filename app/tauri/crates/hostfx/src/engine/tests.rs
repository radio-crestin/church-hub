use super::*;
use crate::io::null::{NullStreams, NULL_DEVICE_ID, NULL_LOOPBACK_ID};
use crate::processor::SlotKind;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::sync::Mutex;

type Events = Arc<Mutex<Vec<(String, Value)>>>;

fn engine() -> (Engine, NullStreams, Events) {
    let events: Events = Arc::default();
    let seen = events.clone();
    let emit: Emit = Arc::new(move |name: &str, fields: Value| seen.lock().unwrap().push((name.to_owned(), fields)));
    (Engine::new(None, emit), NullStreams::default(), events)
}

fn effect(id: &str, effect: &str) -> EffectConfig {
    EffectConfig { id: id.into(), effect: effect.into(), bypass: false, params: BTreeMap::new(), state: Value::Null }
}

fn slot(id: &str, chain: &[(&str, &str)]) -> SlotConfig {
    SlotConfig {
        id: id.into(),
        name: "Vocal plate".into(),
        kind: SlotKind::Send,
        inputs: vec![9],
        outputs: vec![17, 18],
        passthrough: vec![],
        bypass: false,
        chain: chain.iter().map(|(i, e)| effect(i, e)).collect(),
    }
}

/// A ping through `handle`'s deferred answer, ticked as the daemon would until it comes.
fn ping(engine: &mut Engine, streams: &mut NullStreams, slot: &str) -> Result<PingResult, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    crate::commands::ping(engine, json!({ "slot": slot }), || Box::new(move |result| tx.send(result).unwrap()))?;
    let until = Instant::now() + Duration::from_secs(3);
    loop {
        if let Ok(result) = rx.try_recv() {
            return result;
        }
        assert!(Instant::now() < until, "the ping never answered");
        std::thread::sleep(Duration::from_millis(20));
        engine.tick(streams);
    }
}

fn on(streams: &mut NullStreams, engine: &mut Engine, device: &str) {
    engine.configure(streams, Settings { device_id: Some(device.into()), ..Default::default() }).unwrap();
}

#[test]
fn the_engine_runs_only_while_a_slot_needs_it() {
    let (mut engine, mut streams, events) = engine();
    engine.upsert_slot(&mut streams, slot("a", &[("g", "gain")])).unwrap();
    assert_eq!(engine.status(&streams).state, State::Stopped, "no device chosen");
    assert!(engine.status(&streams).slots[0].problem.as_deref().unwrap().contains("No audio device"));
    on(&mut streams, &mut engine, NULL_DEVICE_ID);
    let status = engine.status(&streams);
    assert_eq!(status.state, State::Running);
    assert!(status.slots[0].active);
    assert_eq!(status.device.as_ref().unwrap().sample_rate, 48_000);
    engine.remove_slot(&mut streams, "a").unwrap();
    assert_eq!(engine.status(&streams).state, State::Stopped);
    assert!(streams.is_idle(), "the stream closed with the engine's node");
    let states: Vec<String> = events.lock().unwrap().iter().filter(|(n, _)| n == "fx.state").map(|(_, f)| f["state"].as_str().unwrap().to_owned()).collect();
    assert_eq!(states, vec!["stopped", "running", "stopped"]);
}

#[test]
fn a_device_that_wont_open_is_reported_and_tried_again() {
    let (mut engine, mut streams, _) = engine();
    on(&mut streams, &mut engine, "no-such-card");
    engine.upsert_slot(&mut streams, slot("a", &[])).unwrap();
    let status = engine.status(&streams);
    assert_eq!(status.state, State::Error);
    assert!(status.message.unwrap().contains("no-such-card"));
    engine.remove_slot(&mut streams, "a").unwrap();
    assert_eq!(engine.status(&streams).message, None, "stopped, with nothing to run: no problem left");
    engine.upsert_slot(&mut streams, slot("a", &[])).unwrap();
    on(&mut streams, &mut engine, NULL_DEVICE_ID);
    assert_eq!(engine.status(&streams).state, State::Running, "a new device is tried at once");
}

#[test]
fn changing_parameters_and_the_chain_keeps_the_slot_and_other_channels_rebuild_it() {
    let (mut engine, mut streams, _) = engine();
    on(&mut streams, &mut engine, NULL_DEVICE_ID);
    engine.upsert_slot(&mut streams, slot("a", &[("g", "gain")])).unwrap();
    let (slot_key, effect_key) = (engine.slots[0].key, engine.slots[0].effects[0].key);

    let mut changed = slot("a", &[("comp", "bus-comp"), ("g", "gain")]);
    changed.name = "Drums".into();
    changed.chain[1].params.insert("gain".into(), -6.0);
    engine.upsert_slot(&mut streams, changed).unwrap();
    assert_eq!(engine.slots[0].key, slot_key, "same slot, changed in place");
    assert_eq!(engine.slots[0].effects[1].key, effect_key, "the gain kept, its parameter set in place");
    assert_eq!(engine.slots[0].effects[1].shared.params.get(0), -6.0);
    assert_eq!(engine.slot_config("a").unwrap().chain.iter().map(|e| e.id.as_str()).collect::<Vec<_>>(), vec!["comp", "g"]);

    engine.set_chain("a", vec![effect("g", "gain")]).unwrap();
    assert_eq!(engine.slots[0].effects.len(), 1);
    assert_eq!(engine.slots[0].effects[0].key, effect_key);

    let mut rerouted = engine.slot_config("a").unwrap();
    rerouted.outputs = vec![19, 20];
    engine.upsert_slot(&mut streams, rerouted).unwrap();
    assert_ne!(engine.slots[0].key, slot_key, "other channels: a new slot");
    assert_eq!(engine.slots[0].effects[0].shared.params.get(0), -6.0, "with the same settings");
    engine.remove_slot(&mut streams, "a").unwrap();
    assert!(engine.status(&streams).slots.is_empty());
}

#[test]
fn bad_slots_and_chains_are_refused() {
    let (mut engine, mut streams, _) = engine();
    assert!(engine.upsert_slot(&mut streams, slot("a", &[("x", "no-such-effect")])).is_err());
    let mut zero = slot("a", &[]);
    zero.inputs = vec![0];
    assert!(engine.upsert_slot(&mut streams, zero).is_err());
    assert!(engine.upsert_slot(&mut streams, slot("a", &[("g", "gain"), ("g", "gain")])).unwrap_err().contains("id"));
    let nine: Vec<(String, &str)> = (0..9).map(|i| (format!("g{i}"), "gain")).collect();
    let nine: Vec<(&str, &str)> = nine.iter().map(|(i, e)| (i.as_str(), *e)).collect();
    assert!(engine.upsert_slot(&mut streams, slot("a", &nine)).unwrap_err().contains("at most 8"));
    assert!(engine.set_params("missing", "g", &BTreeMap::new()).is_err());
    engine.upsert_slot(&mut streams, slot("a", &[("g", "gain")])).unwrap();
    assert!(engine.set_params("a", "g", &BTreeMap::from([("nope".into(), 0.0)])).is_err());
    assert!(engine.set_chain("a", vec![effect("x", "no-such-effect")]).is_err());
    assert_eq!(engine.slots[0].effects.len(), 1, "a refused chain changes nothing");
}

#[test]
fn presets_set_every_parameter_and_meters_cannot_be_set() {
    let (mut engine, mut streams, _) = engine();
    engine.upsert_slot(&mut streams, slot("v", &[("c", "bus-comp")])).unwrap();
    engine.set_params("v", "c", &BTreeMap::from([("makeup".into(), 5.0)])).unwrap();
    let applied = engine.apply_preset("v", "c", "drum bus").unwrap();
    assert_eq!(applied["ratio"], 4.0);
    assert_eq!(applied["mix"], 100.0, "what the preset leaves out goes back to its default");
    assert!(!applied.contains_key("reduction"), "meters aren't parameters to set");
    assert!(engine.set_params("v", "c", &BTreeMap::from([("reduction".into(), 3.0)])).unwrap_err().contains("meter"));
    assert!(engine.apply_preset("v", "c", "nope").unwrap_err().contains("Mix glue"), "names the presets there are");
    let two = BTreeMap::from([("threshold".to_owned(), -99.0), ("nope".to_owned(), 1.0)]);
    assert!(engine.set_params("v", "c", &two).is_err());
    assert_eq!(engine.slot_config("v").unwrap().chain[0].params["threshold"], -20.0, "a bad batch changes nothing");
    assert_eq!(engine.set_params("v", "c", &BTreeMap::from([("threshold".into(), -999.0)])).unwrap()["threshold"], -40.0, "clamped to the range");
}

#[test]
fn bypass_goes_to_a_slot_or_one_effect() {
    let (mut engine, mut streams, _) = engine();
    engine.upsert_slot(&mut streams, slot("a", &[("g", "gain"), ("h", "gain")])).unwrap();
    engine.set_bypass("a", Some("h"), true).unwrap();
    engine.set_bypass("a", None, true).unwrap();
    let config = engine.slot_config("a").unwrap();
    assert!(config.bypass && config.chain[1].bypass && !config.chain[0].bypass);
    assert!(engine.set_bypass("a", Some("nope"), true).is_err());
}

#[test]
fn an_installed_plugin_no_scan_found_waits_and_never_loads_from_the_setup() {
    let (mut engine, mut streams, _) = engine();
    on(&mut streams, &mut engine, NULL_DEVICE_ID);
    let mut config = slot("verb", &[("p", "clap:com.example.not-scanned")]);
    let library = std::env::current_exe().unwrap().to_string_lossy().into_owned();
    config.chain[0].state = json!({ "path": library, "data": "c2V0dGluZ3M=" });
    engine.upsert_slot(&mut streams, config).unwrap();
    assert!(engine.slots[0].effects[0].hosted.is_none(), "no plug-in host was started for it");
    let status = engine.status(&streams);
    assert!(status.slots[0].effects[0].not_installed);
    assert!(status.slots[0].active, "the rest of the slot runs");
    assert!(engine.plugin_params("verb", "p").unwrap_err().contains("isn't installed"));
    let kept = engine.slot_config("verb").unwrap();
    assert_eq!(kept.chain[0].state, json!({ "data": "c2V0dGluZ3M=" }), "its own settings kept, no path");
    assert!(engine.plugin_params("verb", "nope").is_err());
}

#[test]
fn a_slot_wider_than_the_device_is_reported_not_run() {
    let (mut engine, mut streams, _) = engine();
    on(&mut streams, &mut engine, NULL_DEVICE_ID);
    let mut wide = slot("a", &[]);
    wide.outputs = vec![40];
    engine.upsert_slot(&mut streams, wide).unwrap();
    let status = engine.status(&streams);
    assert!(!status.slots[0].active);
    assert!(status.slots[0].problem.as_deref().unwrap().contains("USB 40"));
}

#[test]
fn a_ping_through_a_looped_back_device_finds_the_round_trip() {
    let (mut engine, mut streams, _) = engine();
    on(&mut streams, &mut engine, NULL_LOOPBACK_ID);
    let mut config = slot("a", &[("look", "lookahead-test")]);
    config.inputs = vec![3];
    config.outputs = vec![3];
    config.kind = SlotKind::Insert;
    engine.upsert_slot(&mut streams, config).unwrap();
    let (tx, rx) = std::sync::mpsc::channel();
    engine.ping("a", None, Box::new(move |result| tx.send(result).unwrap()));
    let (busy_tx, busy) = std::sync::mpsc::channel();
    engine.ping("a", None, Box::new(move |result| busy_tx.send(result).unwrap()));
    assert!(busy.try_recv().unwrap().unwrap_err().contains("already running"), "a second one fails at once");
    assert!(rx.try_recv().is_err(), "it answers later, not in the call");
    let started = Instant::now();
    while engine.pending_ping.is_some() {
        assert!(started.elapsed() < Duration::from_secs(3), "the capture never came back");
        std::thread::sleep(Duration::from_millis(20));
        engine.tick(&mut streams);
    }
    let result = rx.recv_timeout(Duration::from_secs(1)).unwrap().unwrap();
    // The loopback feeds each block's output back as the next block's input: one 64-frame block.
    assert_eq!(result.samples, 64, "{result:?}");
    assert_eq!(result.chain_latency, 96, "the lookahead's 2 ms");
    assert!((result.total_ms - 160.0 / 48.0).abs() < 1e-3);
    assert!(result.confidence > 0.9);
    // Without the loop, nothing comes back.
    on(&mut streams, &mut engine, NULL_DEVICE_ID);
    assert!(ping(&mut engine, &mut streams, "a").unwrap_err().contains("didn't come back"));
}

#[test]
fn a_ping_in_flight_fails_when_the_engine_stops() {
    let (mut engine, mut streams, _) = engine();
    on(&mut streams, &mut engine, NULL_DEVICE_ID);
    engine.upsert_slot(&mut streams, slot("a", &[])).unwrap();
    let (tx, rx) = std::sync::mpsc::channel();
    engine.ping("a", Some((1, 1)), Box::new(move |result| tx.send(result).unwrap()));
    engine.stream_lost(&streams, NULL_DEVICE_ID, "gone");
    assert!(rx.try_recv().is_err(), "another stream of the card: its own runs on");
    streams = NullStreams::default();
    engine.stream_lost(&streams, NULL_DEVICE_ID, "gone");
    assert!(rx.try_recv().unwrap().unwrap_err().contains("didn't finish"));
    assert!(engine.pending_ping.is_none());
}

#[test]
fn meters_go_out_only_while_they_are_on() {
    let (mut engine, mut streams, events) = engine();
    on(&mut streams, &mut engine, NULL_DEVICE_ID);
    engine.upsert_slot(&mut streams, slot("a", &[("c", "bus-comp")])).unwrap();
    engine.tick(&mut streams);
    let count = |events: &Events| events.lock().unwrap().iter().filter(|(n, _)| n == "fx.meters").count();
    assert_eq!(count(&events), 0);
    engine.set_metering(true);
    engine.tick(&mut streams);
    assert_eq!(count(&events), 1);
    let last = events.lock().unwrap().last().unwrap().1.clone();
    assert!(last["slots"][0]["effects"][0]["meters"].get("reduction").is_some(), "{last}");
    engine.set_metering(false);
    engine.tick(&mut streams);
    assert_eq!(count(&events), 1);
}

#[test]
fn a_plugin_state_is_read_only_while_its_slot_plays() {
    let (mut engine, mut streams, _) = engine();
    engine.upsert_slot(&mut streams, slot("a", &[("g", "gain")])).unwrap();
    assert!(engine.plugin_state("a", "g").unwrap_err().contains("built-in"));
}

#[test]
fn the_daemon_actions_run_through_handle() {
    let (mut engine, mut streams, _) = engine();
    let mut call = |action: &str, args: Value| crate::commands::handle(&mut engine, &mut streams, action, args);
    call("fx.configure", json!({ "deviceId": "null", "bufferFrames": 128 })).unwrap();
    call("fx.upsertSlot", json!({ "slot": { "id": "a", "name": "A", "kind": "insert", "inputs": [1], "outputs": [1], "chain": [{ "id": "g", "effect": "gain" }] } })).unwrap();
    assert_eq!(call("fx.setParams", json!({ "slot": "a", "effect": "g", "values": { "gain": -3 } })).unwrap()["gain"], -3.0);
    call("setBypass", json!({ "slot": "a", "bypass": true })).unwrap();
    let status = call("fx.status", Value::Null).unwrap();
    assert_eq!(status["state"], "running");
    assert_eq!(status["device"]["bufferFrames"], 128);
    assert_eq!(status["slots"][0]["effects"][0]["effect"], "gain");
    assert!(call("fx.effects", Value::Null).unwrap().as_array().unwrap().iter().any(|e| e["id"] == "plate"));
    assert_eq!(call("fx.plugins", Value::Null).unwrap()["scanning"], false, "listing never scans");
    assert!(call("fx.nope", Value::Null).unwrap_err().contains("Unknown"));
    assert!(call("fx.removeSlot", json!({})).unwrap_err().contains("Bad arguments"));
    call("fx.removeSlot", json!({ "id": "a" })).unwrap();
    assert!(crate::commands::ping(&mut engine, json!({}), || panic!("bad args never defer")).unwrap_err().contains("Bad arguments"));
}

#[test]
fn an_effect_whose_output_broke_is_reported_once() {
    let (mut engine, mut streams, events) = engine();
    on(&mut streams, &mut engine, NULL_DEVICE_ID);
    engine.upsert_slot(&mut streams, slot("a", &[("g", "gain")])).unwrap();
    // What the audio thread does when the effect's output goes NaN (processor tests cover that side).
    engine.slots[0].effects[0].shared.faults.fetch_add(3, std::sync::atomic::Ordering::Relaxed);
    engine.tick(&mut streams);
    engine.tick(&mut streams);
    let faults: Vec<Value> = events.lock().unwrap().iter().filter(|(name, _)| name == "fx.effectFault").map(|(_, f)| f.clone()).collect();
    assert_eq!(faults, vec![json!({ "slot": "a", "effect": "g", "blocks": 3 })]);
}
