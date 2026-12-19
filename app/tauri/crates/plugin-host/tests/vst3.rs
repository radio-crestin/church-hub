//! The VST3 backend against Church Hub Test Gain (VST3) (test-plugins/vst3-gain).

mod support;

use plugin_host::backend::{AudioProcess, Backend};
use plugin_protocol::protocol::Format;
use support::{vst3_gain, GAIN, LATENCY, MODE, VST3_GAIN_ID};

const BLOCK: usize = 256;

fn load(channels: usize) -> Box<dyn Backend> {
    plugin_host::load(Format::Vst3, &vst3_gain(), VST3_GAIN_ID, channels).expect("the test plugin loads")
}

/// One block of `input` on every channel; the output channels.
fn run(audio: &mut dyn AudioProcess, channels: usize, input: &[f32]) -> Vec<Vec<f32>> {
    let inputs: Vec<&[f32]> = vec![input; channels];
    let mut outputs = vec![vec![0.0f32; input.len()]; channels];
    let mut slices: Vec<&mut [f32]> = outputs.iter_mut().map(|c| c.as_mut_slice()).collect();
    audio.process(&inputs, &mut slices, input.len());
    outputs
}

/// Sets parameter `id` from its text, as the plugin reads it ("-6 dB", "on").
fn set_text(plugin: &mut dyn Backend, id: u32, text: &str) {
    let value = plugin.text_to_value(id, text).expect("the plugin reads its own text");
    plugin.set_param(id, value).unwrap();
}

fn assert_near(actual: f32, expected: f32) {
    assert!((actual - expected).abs() < 1e-3, "{actual} isn't {expected}");
}

#[test]
fn scan_describes_the_test_plugin() {
    let plugins = plugin_host::scan(&vst3_gain()).unwrap();
    assert_eq!(plugins.len(), 1);
    let plugin = &plugins[0];
    assert_eq!(plugin.format, Format::Vst3);
    assert_eq!(plugin.uid, VST3_GAIN_ID);
    assert_eq!(plugin.name, "Church Hub Test Gain (VST3)");
    assert_eq!(plugin.vendor, "Church Hub");
    assert!(plugin.effect);
    assert_eq!(plugin.path, vst3_gain().to_string_lossy());
}

#[test]
fn loads_for_a_mono_slot_and_rejects_an_unknown_class() {
    assert_eq!(load(1).layout(), "mono in, mono out");
    assert!(plugin_host::load(Format::Vst3, &vst3_gain(), "00000000000000000000000000000000", 1).is_err());
}

#[test]
fn text_sets_a_parameter_and_processing_applies_it() {
    let mut plugin = load(1);
    set_text(plugin.as_mut(), GAIN, "-6 dB");
    assert_eq!(plugin.param(GAIN).unwrap().text, "-6.0 dB");
    let mut audio = plugin.activate(48_000.0, BLOCK as u32).unwrap();
    assert_near(run(audio.as_mut(), 1, &[0.5; BLOCK])[0][BLOCK - 1], 0.25);
    plugin.deactivate(audio);
}

#[test]
fn factory_programs_list_and_load() {
    let mut plugin = load(2);
    assert_eq!(plugin.programs(), ["Default", "Quiet", "Loud"]);
    plugin.load_program(1).unwrap();
    assert_eq!(plugin.param(GAIN).unwrap().text, "-12.0 dB");
    plugin.load_program(2).unwrap();
    assert_eq!(plugin.param(MODE).unwrap().text, "Hot");
}

/// VST3 gives a processor its parameter changes in `process` only, as the plug-in host's slot does.
fn process_a_block(plugin: &mut dyn Backend) {
    let mut audio = plugin.activate(48_000.0, BLOCK as u32).unwrap();
    run(audio.as_mut(), 2, &[0.0; BLOCK]);
    plugin.deactivate(audio);
}

#[test]
fn latency_set_reaches_the_processor_and_shows_on_the_next_activation() {
    let mut plugin = load(2);
    set_text(plugin.as_mut(), LATENCY, "64");
    process_a_block(plugin.as_mut());
    let mut audio = plugin.activate(48_000.0, BLOCK as u32).unwrap();
    assert_eq!(plugin.latency(), 64);
    let mut impulse = vec![0.0f32; BLOCK];
    impulse[0] = 1.0;
    let output = run(audio.as_mut(), 2, &impulse);
    assert_near(output[0][64], 1.0);
    assert_near(output[0][0], 0.0);
    plugin.deactivate(audio);
}

#[test]
fn state_round_trips() {
    let mut plugin = load(2);
    set_text(plugin.as_mut(), GAIN, "-3 dB");
    set_text(plugin.as_mut(), MODE, "hot");
    process_a_block(plugin.as_mut());
    let state = plugin.state().unwrap();

    let mut other = load(2);
    other.set_state(&state).unwrap();
    assert_eq!(other.param(GAIN).unwrap().text, "-3.0 dB");
    assert_eq!(other.param(MODE).unwrap().text, "Hot");
    assert!(other.set_state(b"nonsense").is_err());
}
