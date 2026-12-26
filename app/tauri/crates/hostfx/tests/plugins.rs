//! The whole chain with installed plug-ins: the engine finds one, runs it in a slot's chain through its own plug-in
//! host process (`church-hub-plugin-host`, built here on first use), sets it, keeps and restores its state, saves
//! presets, and survives it crashing or hanging. The test plug-ins come from `plugin-host/test-plugins`; the CLAP one
//! checks here that its processing starts and stops on the audio thread (`CHURCH_HUB_TEST_STRICT_THREADS`).

#[path = "../../plugin-host/tests/support/mod.rs"]
mod support;

use church_hub_hostfx::engine::{Emit, Engine};
use church_hub_hostfx::hosted::instance::Status;
use church_hub_hostfx::hosted::{self, Format, Instance, PluginCall};
use church_hub_hostfx::io::null::{NullStreams, NULL_DEVICE_ID};
use church_hub_hostfx::plugin::{AudioBlock, Params, Plugin};
use church_hub_hostfx::{Settings, SlotConfig, SlotKind};
use plugin_protocol::protocol::{ParamDesc, ParamSet};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

/// The plug-in host binary, built with the test plug-ins (`cargo build -p plugin-host`), and set as the one to run.
fn use_the_plugin_host() {
    static HOST: OnceLock<PathBuf> = OnceLock::new();
    let host = HOST.get_or_init(|| {
        let crates = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().to_path_buf();
        let target = std::env::var_os("CARGO_TARGET_DIR").map(PathBuf::from).unwrap_or_else(|| crates.join("target")).join("test-plugins");
        let cargo = std::env::var("CARGO").unwrap_or_else(|_| "cargo".into());
        let status = Command::new(cargo)
            .args(["build", "--quiet", "--package", "plugin-host", "--bin", "church-hub-plugin-host", "--manifest-path"])
            .arg(crates.join("Cargo.toml"))
            .env("CARGO_TARGET_DIR", &target)
            .status()
            .expect("cargo runs");
        assert!(status.success(), "building church-hub-plugin-host failed: run `cargo build -p plugin-host` to see why");
        let host = target.join("debug").join(format!("church-hub-plugin-host{}", std::env::consts::EXE_SUFFIX));
        assert!(host.is_file(), "no {}: run `cargo build -p plugin-host` first", host.display());
        // Set once, before the first host starts (they inherit it).
        std::env::set_var("CHURCH_HUB_TEST_STRICT_THREADS", "1");
        host
    });
    hosted::set_host_command(host.clone(), vec![]);
}

fn clap_id() -> String {
    Format::Clap.effect_id(support::CLAP_GAIN_ID)
}

fn data_dir(name: &str) -> PathBuf {
    let n = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
    std::env::temp_dir().join(format!("hostfx-plugins-{name}-{}-{n}", std::process::id()))
}

type Events = Arc<Mutex<Vec<(String, Value)>>>;

/// An engine on the null device whose catalog knows the test plug-in (scanned from its folder).
fn engine_with_the_test_plugin(dir: &Path) -> (Engine, NullStreams, Events) {
    let (mut engine, mut streams, events) = new_engine(dir);
    engine.set_plugin_folders(vec![support::clap_gain().parent().unwrap().to_string_lossy().into_owned()]);
    scan(&mut engine);
    engine.configure(&mut streams, Settings { device_id: Some(NULL_DEVICE_ID.into()), ..Default::default() }).unwrap();
    (engine, streams, events)
}

fn new_engine(dir: &Path) -> (Engine, NullStreams, Events) {
    use_the_plugin_host();
    let events: Events = Arc::default();
    let seen = events.clone();
    let emit: Emit = Arc::new(move |name: &str, fields: Value| seen.lock().unwrap().push((name.to_owned(), fields)));
    (Engine::new(Some(dir.to_owned()), emit), NullStreams::default(), events)
}

fn scan(engine: &mut Engine) {
    engine.scan_plugins(false).unwrap();
    wait_until("the scan ends", || !engine.plugins().scanning);
}

fn slot(effect: &str, state: Value) -> SlotConfig {
    serde_json::from_value(json!({
        "id": "verb", "name": "Host Verb", "kind": "insert", "inputs": [1, 2], "outputs": [1, 2],
        "chain": [{ "id": "p", "effect": effect, "state": state }],
    }))
    .unwrap()
}

fn wait_until(what: &str, mut done: impl FnMut() -> bool) {
    let deadline = Instant::now() + Duration::from_secs(60);
    while !done() {
        assert!(Instant::now() < deadline, "timed out waiting until {what}");
        std::thread::sleep(Duration::from_millis(25));
    }
}

fn hosted_state(engine: &mut Engine, streams: &NullStreams) -> String {
    let status = serde_json::to_value(engine.status(streams)).unwrap();
    let effects = status["slots"][0]["effects"].as_array().cloned().unwrap_or_default();
    let plugin = effects.iter().find(|e| e["id"] == "p");
    plugin.and_then(|e| e["hosted"]["state"].as_str()).unwrap_or("none").to_owned()
}

/// Runs a plug-in call here, waiting for its host.
fn run(call: Result<PluginCall, String>) -> Result<Value, String> {
    call.and_then(PluginCall::run)
}

fn params_of(value: Value) -> Vec<ParamDesc> {
    serde_json::from_value(value).unwrap()
}

fn gain(engine: &Engine) -> f64 {
    params_of(run(engine.plugin_params("verb", "p")).unwrap()).into_iter().find(|p| p.name == "Gain").unwrap().value
}

#[test]
fn the_engine_finds_runs_sets_and_restores_an_installed_plugin() {
    let dir = data_dir("restore");
    let (mut engine, mut streams, events) = engine_with_the_test_plugin(&dir);
    let found = engine.plugins();
    let plugin = found.plugins.iter().find(|p| p.uid == support::CLAP_GAIN_ID).expect("the scan finds the test plug-in");
    assert!(plugin.effect);

    engine.upsert_slot(&mut streams, slot(&clap_id(), Value::Null)).unwrap();
    wait_until("it runs", || hosted_state(&mut engine, &streams) == "running");
    let set = params_of(
        run(engine.set_plugin_params(
            "verb",
            "p",
            vec![
                ParamSet { param: "gain".into(), value: None, text: Some("-6 dB".into()) },
                ParamSet { param: "Mode".into(), value: None, text: Some("warm".into()) },
            ],
        ))
        .unwrap(),
    );
    assert_eq!(set.len(), 2);
    assert!((set[0].value + 6.0).abs() < 0.01, "{:?}", set[0]);
    assert_eq!(set[1].text, "Warm");
    let error = run(engine.set_plugin_params("verb", "p", vec![ParamSet { param: "gian".into(), value: Some(1.0), text: None }])).unwrap_err();
    assert!(error.contains("No parameter"), "{error}");

    // The new state goes to the server as an event while the slot plays, and stays with the slot.
    wait_until("the state is sent", || {
        engine.tick(&mut streams);
        events.lock().unwrap().iter().any(|(name, fields)| name == "fx.pluginState" && fields["effect"] == "p")
    });
    let saved = engine.slot_config("verb").unwrap();
    assert!(saved.chain[0].state["data"].is_string());
    let statuses: Vec<Value> = events.lock().unwrap().iter().filter(|(name, _)| name == "fx.pluginStatus").map(|(_, fields)| fields.clone()).collect();
    assert_eq!(statuses.len(), 1, "one status, until it changes: {statuses:?}");
    assert_eq!((&statuses[0]["slot"], &statuses[0]["effect"], &statuses[0]["status"]["state"]), (&json!("verb"), &json!("p"), &json!("running")));
    engine.shutdown(&mut streams);
    drop(engine);

    // A new engine given the slot as the server kept it.
    let (mut again, mut streams, _) = engine_with_the_test_plugin(&dir);
    again.upsert_slot(&mut streams, saved).unwrap();
    wait_until("it runs again", || hosted_state(&mut again, &streams) == "running");
    let params = params_of(run(again.plugin_params("verb", "p")).unwrap());
    assert!((params.iter().find(|p| p.name == "Gain").unwrap().value + 6.0).abs() < 0.01, "restored");
    assert_eq!(params.iter().find(|p| p.name == "Mode").unwrap().text, "Warm");
    again.shutdown(&mut streams);
    let _ = std::fs::remove_dir_all(dir);
}

#[test]
fn a_plugin_state_is_read_only_while_its_slot_plays() {
    let dir = data_dir("state");
    let (mut engine, mut streams, _) = new_engine(&dir);
    engine.set_plugin_folders(vec![support::clap_gain().parent().unwrap().to_string_lossy().into_owned()]);
    scan(&mut engine);
    // No device: the slot is kept but doesn't play, and a VST3 would report settings it hasn't applied yet.
    engine.upsert_slot(&mut streams, slot(&clap_id(), Value::Null)).unwrap();
    wait_until("its host runs", || hosted_state(&mut engine, &streams) == "running");
    assert!(engine.plugin_state("verb", "p").unwrap_err().contains("isn't running"));
    assert!(engine.save_plugin_preset("verb", "p", "x").unwrap_err().contains("isn't running"));
    engine.configure(&mut streams, Settings { device_id: Some(NULL_DEVICE_ID.into()), ..Default::default() }).unwrap();
    let state = run(engine.plugin_state("verb", "p")).unwrap();
    assert!(state["data"].as_str().is_some_and(|d| !d.is_empty()));
    engine.shutdown(&mut streams);
    let _ = std::fs::remove_dir_all(dir);
}

#[test]
fn a_plugin_the_scan_hasnt_found_never_loads_from_a_path_and_waits_with_its_settings() {
    let dir = data_dir("missing");
    let (mut engine, mut streams, _) = engine_with_the_test_plugin(&dir);
    engine.upsert_slot(&mut streams, slot(&clap_id(), Value::Null)).unwrap();
    wait_until("it runs", || hosted_state(&mut engine, &streams) == "running");
    run(engine.set_plugin_params("verb", "p", vec![ParamSet { param: "Gain".into(), value: Some(-9.0), text: None }])).unwrap();
    let data = run(engine.plugin_state("verb", "p")).unwrap()["data"].clone();
    engine.shutdown(&mut streams);
    drop(engine);

    // An engine whose scan never found the plug-in, its state naming the real library to load.
    let elsewhere = data_dir("missing-elsewhere");
    let (mut engine, mut streams, _) = new_engine(&elsewhere);
    engine.configure(&mut streams, Settings { device_id: Some(NULL_DEVICE_ID.into()), ..Default::default() }).unwrap();
    engine.upsert_slot(&mut streams, slot(&clap_id(), json!({ "data": data, "path": support::clap_gain() }))).unwrap();
    std::thread::sleep(Duration::from_millis(300));
    let status = serde_json::to_value(engine.status(&streams)).unwrap();
    let live = &status["slots"][0]["effects"][0];
    assert!(live["hosted"].is_null() && live["notInstalled"] == true, "nothing loaded from the path: {live}");
    assert!(engine.plugin_params("verb", "p").is_err());
    assert_eq!(engine.slot_config("verb").unwrap().chain[0].state, json!({ "data": data }), "its settings kept, no path");

    // A scan that finds the plug-in starts it with them.
    engine.set_plugin_folders(vec![support::clap_gain().parent().unwrap().to_string_lossy().into_owned()]);
    scan(&mut engine);
    wait_until("it runs once found", || {
        engine.tick(&mut streams);
        hosted_state(&mut engine, &streams) == "running"
    });
    assert!((gain(&engine) + 9.0).abs() < 0.01, "its settings came back");
    engine.shutdown(&mut streams);
    let _ = std::fs::remove_dir_all(dir);
    let _ = std::fs::remove_dir_all(elsewhere);
}

#[test]
fn presets_are_saved_and_loaded_by_name() {
    let dir = data_dir("presets");
    let (mut engine, mut streams, _) = engine_with_the_test_plugin(&dir);
    engine.upsert_slot(&mut streams, slot(&clap_id(), Value::Null)).unwrap();
    wait_until("it runs", || hosted_state(&mut engine, &streams) == "running");
    run(engine.set_plugin_params("verb", "p", vec![ParamSet { param: "Gain".into(), value: Some(-12.0), text: None }])).unwrap();
    let saved = run(engine.save_plugin_preset("verb", "p", "Quiet vocal")).unwrap();
    let path = saved["path"].as_str().unwrap();
    assert!(path.ends_with("Quiet vocal.clappreset"), "{path}");
    run(engine.set_plugin_params("verb", "p", vec![ParamSet { param: "Gain".into(), value: Some(3.0), text: None }])).unwrap();

    let listed = run(engine.plugin_presets("verb", "p")).unwrap();
    assert_eq!(listed["files"][0]["name"], "Quiet vocal");
    let loaded = run(engine.load_plugin_preset("verb", "p", "quiet VOCAL")).unwrap();
    assert_eq!(loaded["source"], "file");
    assert!((gain(&engine) + 12.0).abs() < 0.01);
    assert!(run(engine.load_plugin_preset("verb", "p", "nope")).unwrap_err().contains("Quiet vocal"), "names the presets there are");
    engine.shutdown(&mut streams);
    let _ = std::fs::remove_dir_all(dir);
}

#[test]
fn a_chain_runs_a_built_in_effect_and_an_installed_plugin_in_order() {
    let dir = data_dir("chain");
    let (mut engine, mut streams, _) = engine_with_the_test_plugin(&dir);
    let mut config = slot(&clap_id(), Value::Null);
    config.chain.insert(0, serde_json::from_value(json!({ "id": "g", "effect": "gain", "params": { "gain": -6 } })).unwrap());
    engine.upsert_slot(&mut streams, config).unwrap();
    wait_until("it runs", || hosted_state(&mut engine, &streams) == "running");
    let status = serde_json::to_value(engine.status(&streams)).unwrap();
    assert_eq!(status["slots"][0]["effects"].as_array().unwrap().iter().map(|e| e["id"].clone()).collect::<Vec<_>>(), vec![json!("g"), json!("p")]);
    assert!(status["slots"][0]["active"].as_bool().unwrap());
    // Taking the plug-in out of the chain leaves the built-in effect running.
    engine.set_chain("verb", vec![serde_json::from_value(json!({ "id": "g", "effect": "gain" })).unwrap()]).unwrap();
    assert_eq!(engine.slot_config("verb").unwrap().chain.len(), 1);
    engine.shutdown(&mut streams);
    let _ = std::fs::remove_dir_all(dir);
}

/// Runs `blocks` blocks of a constant 0.5 through the proxy: the output's last sample, and the longest a block took.
fn run_blocks(proxy: &mut dyn Plugin, blocks: usize) -> (f32, Duration) {
    let params = Params::new(&[]);
    let mut longest = Duration::ZERO;
    let mut last = 0.0;
    for _ in 0..blocks {
        let mut data = vec![0.5f32; 128];
        let mut audio = AudioBlock::new(&mut data, 64, 64, 2);
        let started = Instant::now();
        proxy.start(&audio);
        proxy.process(&mut audio, &params);
        longest = longest.max(started.elapsed());
        last = data[63];
        // Roughly the engine's pace at 64 samples, 48 kHz.
        std::thread::sleep(Duration::from_micros(1300));
    }
    (last, longest)
}

/// Plays until the slot gives this level. On a busy machine a block can miss its deadline and play dry (0.5), so
/// no single block of a fixed count can be trusted to be a processed one.
fn wait_to_hear(proxy: &mut dyn Plugin, what: &str, level: f32) {
    wait_until(what, || (run_blocks(proxy, 1).0 - level).abs() < 0.01);
}

#[test]
fn a_plugin_that_crashes_costs_its_slot_a_block_not_the_engine() {
    use_the_plugin_host();
    let path = support::clap_gain();
    let instance = Instance::start(&clap_id(), &path.to_string_lossy(), 2, 48_000.0, 64, None).unwrap();
    wait_until("it runs", || matches!(instance.status(), Status::Running { .. }));
    let mut proxy = instance.proxy(SlotKind::Insert);
    proxy.prepare(48_000.0, 64, 2);
    wait_until("it's prepared", || instance.shared().ready());

    instance.set_params(vec![ParamSet { param: "Gain".into(), value: Some(-6.0206), text: None }]).unwrap();
    wait_to_hear(&mut proxy, "-6 dB applied", 0.25);
    // Let the state with this gain reach the instance, so the restart brings it back.
    wait_until("the state is taken", || {
        instance.refresh_state();
        instance.take_fresh_state().is_some()
    });

    // It may crash before it even answers.
    let _ = instance.set_params(vec![ParamSet { param: "Crash".into(), value: Some(1.0), text: None }]);
    let (out, longest) = run_blocks(&mut proxy, 200);
    assert_eq!(out, 0.5, "the insert plays dry while its plug-in is down");
    assert!(longest < Duration::from_millis(2), "a block never waits past its deadline: {longest:?}");
    assert!(matches!(instance.status(), Status::Crashed { restarting: true, .. }), "{:?}", instance.status());

    wait_until("it restarts", || {
        instance.tick();
        matches!(instance.status(), Status::Running { .. })
    });
    wait_until("it's prepared again", || instance.shared().ready());
    wait_to_hear(&mut proxy, "back, with the gain it had before the crash", 0.25);
}

#[test]
fn a_crash_in_a_running_slot_is_reported_once() {
    let dir = data_dir("crash");
    let (mut engine, mut streams, events) = engine_with_the_test_plugin(&dir);
    engine.upsert_slot(&mut streams, slot(&clap_id(), Value::Null)).unwrap();
    wait_until("it runs", || hosted_state(&mut engine, &streams) == "running");
    let _ = run(engine.set_plugin_params("verb", "p", vec![ParamSet { param: "Crash".into(), value: Some(1.0), text: None }]));
    wait_until("the crash is reported", || {
        engine.tick(&mut streams);
        events.lock().unwrap().iter().any(|(name, _)| name == "fx.pluginCrashed")
    });
    engine.tick(&mut streams);
    let crashes = events.lock().unwrap().iter().filter(|(name, _)| name == "fx.pluginCrashed").count();
    assert_eq!(crashes, 1);
    assert!(events.lock().unwrap().iter().any(|(name, fields)| name == "fx.pluginStatus" && fields["status"]["state"] == "crashed"), "the crash is a status too");
    engine.shutdown(&mut streams);
    let _ = std::fs::remove_dir_all(dir);
}

#[test]
fn a_send_whose_plugin_is_down_goes_silent() {
    use_the_plugin_host();
    let path = support::clap_gain();
    let instance = Instance::start(&clap_id(), &path.to_string_lossy(), 2, 48_000.0, 64, None).unwrap();
    let mut proxy = instance.proxy(SlotKind::Send);
    proxy.prepare(48_000.0, 64, 2);
    // Still loading: nothing goes back to the console.
    let (out, _) = run_blocks(&mut proxy, 1);
    assert_eq!(out, 0.0);
}

#[test]
fn a_vst3_plugin_takes_text_factory_presets_and_reports_its_latency() {
    use_the_plugin_host();
    let path = support::vst3_gain();
    let id = Format::Vst3.effect_id(support::VST3_GAIN_ID);
    let instance = Instance::start(&id, &path.to_string_lossy(), 1, 48_000.0, 64, None).unwrap();
    wait_until("it runs", || matches!(instance.status(), Status::Running { .. }));
    assert_eq!(instance.loaded().unwrap().layout, "mono in, mono out");

    let set = instance.set_params(vec![ParamSet { param: "Gain".into(), value: None, text: Some("-6 dB".into()) }]).unwrap();
    assert_eq!(set[0].text, "-6.0 dB");
    let mut proxy = instance.proxy(SlotKind::Insert);
    proxy.prepare(48_000.0, 64, 1);
    wait_until("it's prepared", || instance.shared().ready());
    let params = Params::new(&[]);
    let mut data = vec![0.5f32; 64];
    for _ in 0..20 {
        data.fill(0.5);
        let mut audio = AudioBlock::new(&mut data, 64, 64, 1);
        proxy.start(&audio);
        proxy.process(&mut audio, &params);
        std::thread::sleep(Duration::from_millis(1));
    }
    assert!((data[63] - 0.25).abs() < 0.01, "-6 dB on a mono slot: {}", data[63]);

    let programs = instance.programs().unwrap();
    assert_eq!(programs, vec!["Default", "Quiet", "Loud"]);
    instance.load_program(1).unwrap();
    let gain = instance.params().unwrap().into_iter().find(|p| p.name == "Gain").unwrap();
    assert_eq!(gain.text, "-12.0 dB");

    instance.set_params(vec![ParamSet { param: "Latency".into(), value: Some(64.0), text: None }]).unwrap();
    wait_until("the new latency is reported", || instance.latency() == 64);
}

#[test]
fn a_bundle_that_fails_its_scan_is_blocked_until_unblocked() {
    let dir = data_dir("blocklist");
    let folder = dir.join("plugins");
    std::fs::create_dir_all(&folder).unwrap();
    std::fs::write(folder.join("Broken.clap"), b"not a plug-in").unwrap();
    let (mut engine, _, _) = new_engine(&dir);
    engine.set_plugin_folders(vec![folder.to_string_lossy().into_owned()]);
    scan(&mut engine);
    let view = engine.plugins();
    let blocked = view.blocked.iter().find(|b| b.path.ends_with("Broken.clap")).expect("blocked");
    assert!(blocked.reason.contains("while being scanned"), "{}", blocked.reason);
    assert!(!view.plugins.iter().any(|p| p.path.ends_with("Broken.clap")));

    // Scanning again doesn't probe it again; unblocking does.
    engine.scan_plugins(true).unwrap();
    wait_until("the scan ends", || !engine.plugins().scanning);
    assert_eq!(engine.plugins().blocked.len(), 1);
    let view = engine.unblock_plugin(&blocked.path).unwrap();
    assert!(view.blocked.is_empty());
    let _ = std::fs::remove_dir_all(dir);
}

#[test]
fn a_rate_or_block_change_while_it_loads_reaches_the_plugin() {
    use_the_plugin_host();
    let path = support::vst3_gain();
    let id = Format::Vst3.effect_id(support::VST3_GAIN_ID);
    let instance = Instance::start(&id, &path.to_string_lossy(), 1, 48_000.0, 64, None).unwrap();
    let mut proxy = instance.proxy(SlotKind::Insert);
    // The engine moved to 256-frame blocks before the host answered its Load (at 64).
    proxy.prepare(48_000.0, 256, 1);
    wait_until("it runs", || matches!(instance.status(), Status::Running { .. }));
    instance.set_params(vec![ParamSet { param: "Gain".into(), value: None, text: Some("-6 dB".into()) }]).unwrap();
    wait_until("it's prepared for 256", || instance.shared().ready());
    let params = Params::new(&[]);
    let mut data = vec![0.5f32; 256];
    for _ in 0..20 {
        data.fill(0.5);
        let mut audio = AudioBlock::new(&mut data, 256, 256, 1);
        proxy.start(&audio);
        proxy.process(&mut audio, &params);
        std::thread::sleep(Duration::from_millis(5));
    }
    assert!((data[255] - 0.25).abs() < 0.01, "the whole 256-frame block went through the plug-in: {}", data[255]);
    assert!(matches!(instance.status(), Status::Running { .. }), "its host is alive: {:?}", instance.status());
}

/// A hosted plug-in whose output went NaN is reset the only way its state can be: the processor calls `reset`, and the
/// watchdog restarts its host like a crash, with the settings it had.
#[test]
fn a_plugin_whose_output_went_nan_has_its_host_restarted() {
    use_the_plugin_host();
    let path = support::clap_gain();
    let instance = Instance::start(&clap_id(), &path.to_string_lossy(), 2, 48_000.0, 64, None).unwrap();
    wait_until("it runs", || matches!(instance.status(), Status::Running { .. }));
    let pid = instance.host_pid().unwrap();
    let mut proxy = instance.proxy(SlotKind::Insert);
    proxy.prepare(48_000.0, 64, 2);
    wait_until("it's prepared", || instance.shared().ready());

    proxy.reset();
    wait_until("its host is killed for the NaN", || {
        instance.tick();
        matches!(instance.status(), Status::Crashed { ref message, restarting: true, .. } if message.contains("NaN"))
    });
    wait_until("it restarts", || {
        instance.tick();
        matches!(instance.status(), Status::Running { .. }) && instance.host_pid().is_some_and(|p| p != pid)
    });
    wait_until("it's prepared again", || instance.shared().ready());
    let (out, _) = run_blocks(&mut proxy, 50);
    assert!((out - 0.5).abs() < 0.01, "it plays again: {out}");
}

/// A host that stops (SIGSTOP: its main and audio threads both hang) is noticed by the heartbeat, killed and
/// restarted, and a call to it meanwhile waits on the instance's own thread, never its caller's.
#[cfg(unix)]
#[test]
fn a_hung_plugin_host_is_killed_and_restarted_without_holding_up_its_callers() {
    use_the_plugin_host();
    let path = support::clap_gain();
    let instance = Instance::start(&clap_id(), &path.to_string_lossy(), 2, 48_000.0, 64, None).unwrap();
    wait_until("it runs", || matches!(instance.status(), Status::Running { .. }));
    let pid = instance.host_pid().unwrap();
    unsafe { libc::kill(pid as i32, libc::SIGSTOP) };

    let asked = Instant::now();
    let (answered, answer) = std::sync::mpsc::channel();
    let hung = instance.clone();
    instance.run_off(move || answered.send(hung.params()).unwrap());
    assert!(asked.elapsed() < Duration::from_millis(100), "run_off returned at once");

    let deadline = Instant::now() + Duration::from_secs(40);
    loop {
        instance.tick();
        if let Status::Crashed { message, restarting, .. } = instance.status() {
            assert!(message.contains("stopped responding"), "{message}");
            assert!(restarting);
            break;
        }
        assert!(Instant::now() < deadline, "the hung host was never killed: {:?}", instance.status());
        std::thread::sleep(Duration::from_millis(50));
    }
    assert!(answer.recv_timeout(Duration::from_secs(5)).unwrap().is_err(), "the call to the hung host failed");
    wait_until("it restarts", || {
        instance.tick();
        matches!(instance.status(), Status::Running { .. }) && instance.host_pid().is_some_and(|p| p != pid)
    });
    assert!(instance.params().is_ok(), "the new host answers");
}

/// CLAP has processing start and stop on the audio thread: a restart for a new latency (deactivate, activate) and the
/// test run keep to that, or the strict test plug-in aborts its host.
#[test]
fn a_clap_plugin_starts_and_stops_processing_on_the_audio_thread() {
    use_the_plugin_host();
    let path = support::clap_gain();
    let instance = Instance::start(&clap_id(), &path.to_string_lossy(), 2, 48_000.0, 64, None).unwrap();
    wait_until("it runs", || matches!(instance.status(), Status::Running { .. }));
    let pid = instance.host_pid();
    let mut proxy = instance.proxy(SlotKind::Insert);
    proxy.prepare(48_000.0, 64, 2);
    wait_until("it's prepared", || instance.shared().ready());
    run_blocks(&mut proxy, 20);
    instance.set_params(vec![ParamSet { param: "Latency".into(), value: Some(32.0), text: None }]).unwrap();
    wait_until("the restart for its latency", || instance.latency() == 32);
    let (out, _) = run_blocks(&mut proxy, 50);
    assert!(matches!(instance.status(), Status::Running { .. }) && instance.host_pid() == pid, "the same host runs on: {:?}", instance.status());
    assert!((out - 0.5).abs() < 0.01, "processing again: {out}");
}
