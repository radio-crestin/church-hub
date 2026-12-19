//! The whole chain on a real third-party plug-in installed for testing (never in CI): the engine scans it, starts
//! its plug-in host, and blocks go through the shared memory. Skipped unless `CHURCH_HUB_TEST_VST3` or
//! `CHURCH_HUB_TEST_CLAP` names one:
//!
//!   CHURCH_HUB_TEST_VST3="…/Some.vst3" cargo test -p church-hub-hostfx --test real_plugins -- --ignored --nocapture
//!   CHURCH_HUB_TEST_CLAP="…/Some.clap" cargo test -p church-hub-hostfx --test real_plugins -- --ignored --nocapture
//!
//! `CHURCH_HUB_TEST_EDITOR=1` opens its window for a few seconds too.

use church_hub_hostfx::engine::{Emit, Engine};
use church_hub_hostfx::hosted::{self, instance::Status, Instance};
use church_hub_hostfx::plugin::{AudioBlock, Params, Plugin};
use church_hub_hostfx::SlotKind;
use plugin_protocol::protocol::ParamSet;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Arc;
use std::time::{Duration, Instant};

fn use_the_plugin_host() {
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
    hosted::set_host_command(target.join("debug").join(format!("church-hub-plugin-host{}", std::env::consts::EXE_SUFFIX)), vec![]);
}

fn wait_running(instance: &Instance) {
    let deadline = Instant::now() + Duration::from_secs(30);
    loop {
        match instance.status() {
            Status::Running { .. } => return,
            Status::Starting if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(50)),
            other => panic!("didn't load: {other:?}"),
        }
    }
}

#[test]
#[ignore = "needs a real plug-in: CHURCH_HUB_TEST_VST3"]
fn a_real_vst3_loads_processes_and_takes_parameters() {
    a_real_plugin_loads_processes_and_takes_parameters("CHURCH_HUB_TEST_VST3");
}

#[test]
#[ignore = "needs a real plug-in: CHURCH_HUB_TEST_CLAP"]
fn a_real_clap_loads_processes_and_takes_parameters() {
    a_real_plugin_loads_processes_and_takes_parameters("CHURCH_HUB_TEST_CLAP");
}

/// The plug-in the environment variable `var` names.
fn a_real_plugin_loads_processes_and_takes_parameters(var: &str) {
    let Ok(path) = std::env::var(var) else {
        eprintln!("skipped: {var} names no plug-in");
        return;
    };
    use_the_plugin_host();
    let emit: Emit = Arc::new(|_: &str, _| {});
    let mut engine = Engine::new(None, emit);
    engine.set_plugin_folders(vec![Path::new(&path).parent().unwrap().to_string_lossy().into_owned()]);
    engine.scan_plugins(false).unwrap();
    while engine.plugins().scanning {
        std::thread::sleep(Duration::from_millis(50));
    }
    let view = engine.plugins();
    let plugin = view.plugins.iter().find(|p| p.path == path).unwrap_or_else(|| panic!("the scan didn't find it: {:?}", view.blocked));
    let id = plugin.format.effect_id(&plugin.uid);
    let instance = Instance::start(&id, &path, 2, 48_000.0, 64, None).unwrap();
    wait_running(&instance);
    println!("{:#?}", instance.loaded().unwrap());
    let params = instance.params().unwrap();
    println!("{} params, first: {:?}", params.len(), params.iter().take(5).collect::<Vec<_>>());

    let mut proxy = instance.proxy(SlotKind::Insert);
    proxy.prepare(48_000.0, 64, 2);
    let empty = Params::new(&[]);
    let mut data = vec![0.0f32; 128];
    let mut processed = 0;
    for block in 0..2000 {
        for (i, s) in data.iter_mut().enumerate() {
            *s = ((block * 64 + i % 64) as f32 * 0.05).sin() * 0.3;
        }
        let mut audio = AudioBlock::new(&mut data, 64, 64, 2);
        proxy.start(&audio);
        proxy.process(&mut audio, &empty);
        if proxy.own_time().is_some() {
            processed += 1;
        }
        std::thread::sleep(Duration::from_micros(300));
    }
    let live = instance.live_status();
    println!("processed {processed}/2000, late {}, cpu {:.2}% allocations {:?}", live.late_blocks, live.plugin_cpu, live.allocations);
    assert!(processed > 1900);

    if let Some(first) = params.iter().find(|p| !p.read_only && !p.hidden) {
        let set = instance.set_params(vec![ParamSet { param: first.name.clone(), value: Some(first.min + (first.max - first.min) * 0.25), text: None }]).unwrap();
        println!("set {} → {}", set[0].name, set[0].text);
    }
    let state = instance.current_state().unwrap();
    println!("state {} bytes (base64)", state.len());
    println!("programs {:?}", instance.programs().unwrap().iter().take(5).collect::<Vec<_>>());

    if std::env::var("CHURCH_HUB_TEST_EDITOR").is_ok() {
        instance.open_editor().unwrap();
        std::thread::sleep(Duration::from_secs(6));
        assert!(instance.live_status().editor_open);
        instance.close_editor().unwrap();
    }
}
