//! The CLAP backend against Church Hub Test Gain (CLAP) (test-plugins/clap-gain).

mod support;

use plugin_protocol::protocol::Format;
use plugin_host::backend::{AudioProcess, Backend, Notice};
use support::{clap_gain, CLAP_GAIN_ID, CRASH, GAIN, LATENCY, MODE};

const BLOCK: usize = 256;

fn load(channels: usize) -> Box<dyn Backend> {
    plugin_host::load(Format::Clap, &clap_gain(), CLAP_GAIN_ID, channels).expect("the test plugin loads")
}

/// One block of `input` on every channel; the output channels.
fn run(audio: &mut dyn AudioProcess, channels: usize, input: &[f32]) -> Vec<Vec<f32>> {
    let inputs: Vec<&[f32]> = vec![input; channels];
    let mut outputs = vec![vec![0.0f32; input.len()]; channels];
    let mut slices: Vec<&mut [f32]> = outputs.iter_mut().map(|c| c.as_mut_slice()).collect();
    audio.process(&inputs, &mut slices, input.len());
    outputs
}

fn assert_near(actual: f32, expected: f32) {
    assert!((actual - expected).abs() < 1e-4, "{actual} isn't {expected}");
}

#[test]
fn scan_describes_the_test_plugin() {
    let plugins = plugin_host::scan(&clap_gain()).unwrap();
    assert_eq!(plugins.len(), 1);
    let plugin = &plugins[0];
    assert_eq!(plugin.format, Format::Clap);
    assert_eq!(plugin.uid, CLAP_GAIN_ID);
    assert_eq!(plugin.name, "Church Hub Test Gain (CLAP)");
    assert_eq!(plugin.vendor, "Church Hub");
    assert_eq!(plugin.version, "1.0.0");
    assert_eq!(plugin.features, ["audio-effect", "utility", "stereo"]);
    assert_eq!(plugin.category, "utility");
    assert!(plugin.effect);
    assert_eq!(plugin.path, clap_gain().to_string_lossy());
}

#[test]
fn loads_for_mono_and_stereo_slots() {
    let mono = load(1);
    assert_eq!(mono.description().uid, CLAP_GAIN_ID);
    assert_eq!(mono.layout(), "stereo in, stereo out; the mono input feeds left and right; left and right averaged to mono");
    assert_eq!(load(2).layout(), "stereo in, stereo out");
    assert!(plugin_host::load(Format::Clap, &clap_gain(), "com.example.missing", 2).is_err());
}

#[test]
fn parameters_list_in_plain_units_and_set_by_value_or_text() {
    let mut plugin = load(2);
    let params = plugin.params();
    let names: Vec<&str> = params.iter().map(|p| p.name.as_str()).collect();
    assert_eq!(names, ["Gain", "Mode", "Latency", "Crash"]);
    let gain = &params[0];
    assert_eq!((gain.min, gain.max, gain.default, gain.value, gain.steps), (-60.0, 12.0, 0.0, 0.0, 0));
    assert_eq!((gain.text.as_str(), gain.group.as_str()), ("0.0 dB", "Main"));
    let mode = &params[1];
    assert_eq!(mode.steps, 2);
    assert_eq!(mode.choices, ["Clean", "Warm", "Hot"]);
    assert_eq!(params[2].steps, 512);
    assert!(params[2].choices.is_empty(), "too many steps to list");

    plugin.set_param(GAIN, -6.0).unwrap();
    let gain = plugin.param(GAIN).unwrap();
    assert_eq!((gain.value, gain.text.as_str()), (-6.0, "-6.0 dB"));
    plugin.set_param(GAIN, 100.0).unwrap();
    assert_eq!(plugin.param(GAIN).unwrap().value, 12.0, "clamped");
    plugin.set_param(MODE, 1.4).unwrap();
    assert_eq!(plugin.param(MODE).unwrap().text, "Warm", "rounded to a step");
    assert_eq!(plugin.text_to_value(GAIN, "-12 dB"), Some(-12.0));
    assert_eq!(plugin.text_to_value(MODE, "hot"), Some(2.0));
    assert!(plugin.set_param(99, 0.0).is_err());
}

#[test]
fn processing_applies_the_gain_and_changes_reach_the_audio_side() {
    let mut plugin = load(2);
    let mut audio = plugin.activate(48_000.0, BLOCK as u32).unwrap();
    let ones = vec![1.0f32; BLOCK];
    for channel in run(audio.as_mut(), 2, &ones) {
        assert_near(channel[BLOCK - 1], 1.0);
    }
    plugin.set_param(GAIN, -6.0206).unwrap();
    assert_eq!(plugin.param(GAIN).unwrap().value, -6.0206, "the value set shows before the audio side takes it");
    // On another thread, like the host's audio thread.
    let audio = std::thread::scope(|s| {
        s.spawn(move || {
            for channel in run(audio.as_mut(), 2, &ones) {
                assert_near(channel[0], 0.5);
            }
            audio
        })
        .join()
        .unwrap()
    });
    plugin.deactivate(audio);
    assert_eq!(plugin.param(GAIN).unwrap().value, -6.0206);
    assert!(plugin.take_notices().is_empty(), "nothing changed on the plugin's side");
}

#[test]
fn mono_and_wide_slots_are_fed_and_filled() {
    let mut mono = load(1);
    mono.set_param(GAIN, -6.0206).unwrap();
    let mut audio = mono.activate(48_000.0, BLOCK as u32).unwrap();
    assert_near(run(audio.as_mut(), 1, &[1.0; 64])[0][63], 0.5);
    mono.deactivate(audio);

    let mut wide = load(4);
    let mut audio = wide.activate(48_000.0, BLOCK as u32).unwrap();
    for channel in run(audio.as_mut(), 4, &[0.25; 64]) {
        assert_near(channel[63], 0.25);
    }
    wide.deactivate(audio);
}

#[test]
fn a_change_left_in_the_ring_survives_deactivation() {
    let mut plugin = load(2);
    let audio = plugin.activate(48_000.0, BLOCK as u32).unwrap();
    plugin.set_param(GAIN, -20.0).unwrap();
    plugin.deactivate(audio);
    assert_eq!(plugin.param(GAIN).unwrap().value, -20.0);
}

#[test]
fn state_round_trips() {
    let mut plugin = load(2);
    plugin.set_param(GAIN, -3.0).unwrap();
    plugin.set_param(MODE, 2.0).unwrap();
    plugin.set_param(CRASH, 1.0).unwrap();
    let state = plugin.state().unwrap();

    let mut other = load(2);
    other.set_state(&state).unwrap();
    assert_eq!(other.param(GAIN).unwrap().value, -3.0);
    assert_eq!(other.param(MODE).unwrap().text, "Hot");
    assert_eq!(other.param(CRASH).unwrap().text, "Off", "a crash switch isn't saved");
    assert!(other.set_state(b"nonsense").is_err());
}

#[test]
fn latency_is_reported_and_a_change_while_active_asks_for_a_restart() {
    let mut plugin = load(2);
    plugin.set_param(LATENCY, 64.0).unwrap();
    plugin.take_notices();
    let mut audio = plugin.activate(48_000.0, BLOCK as u32).unwrap();
    assert_eq!(plugin.latency(), 64);

    plugin.set_param(LATENCY, 128.0).unwrap();
    run(audio.as_mut(), 2, &[0.0; BLOCK]);
    assert!(plugin.take_notices().contains(&Notice::RestartRequested));

    plugin.deactivate(audio);
    let mut audio = plugin.activate(48_000.0, BLOCK as u32).unwrap();
    assert_eq!(plugin.latency(), 128);
    let mut impulse = vec![0.0f32; BLOCK];
    impulse[0] = 1.0;
    let output = run(audio.as_mut(), 2, &impulse);
    assert_near(output[0][128], 1.0);
    assert_near(output[0][0], 0.0);
    plugin.deactivate(audio);
    assert_eq!(plugin.latency(), 128, "the last one reported, while inactive");
}
