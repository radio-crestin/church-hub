use super::render;
use super::wav_out::{write_wav, Format};
use audio_io::WavReader;
use serde_json::{json, Value};
use std::f32::consts::PI;
use std::path::PathBuf;

const RATE: u32 = 48_000;

fn temp(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("church-hub-render-{}-{name}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

fn sine(hz: f32, amplitude: f32, i: usize) -> f32 {
    amplitude * (2.0 * PI * hz * i as f32 / RATE as f32).sin()
}

/// Renders `input` through `ops` and reads the output back.
fn run(name: &str, input: &[f32], ops: Value) -> Vec<f32> {
    let dir = temp(name);
    let (source, out) = (dir.join("in.wav"), dir.join("out.wav"));
    write_wav(source.to_str().unwrap(), input, RATE, Format::Float32).unwrap();
    let answer = render(&json!({
        "path": source, "startS": 0.0, "durationS": input.len() as f64 / RATE as f64,
        "out": out, "format": "float32", "ops": ops,
    }))
    .unwrap();
    assert_eq!(answer["sampleRate"], RATE);
    let mut reader = WavReader::open(&out).unwrap();
    assert_eq!(reader.channels(), 1);
    let mut samples = Vec::new();
    reader.read(reader.frames() as usize, &mut samples).unwrap();
    assert_eq!(answer["frames"], samples.len());
    std::fs::remove_dir_all(dir).unwrap();
    samples
}

/// The amplitude of `hz` in the second half of `x` (past the filters' settling).
fn amplitude_at(x: &[f32], hz: f32) -> f32 {
    let half = &x[x.len() / 2..];
    let (mut re, mut im) = (0.0f64, 0.0f64);
    for (i, v) in half.iter().enumerate() {
        let phase = 2.0 * std::f64::consts::PI * hz as f64 * i as f64 / RATE as f64;
        re += *v as f64 * phase.cos();
        im += *v as f64 * phase.sin();
    }
    (2.0 * (re * re + im * im).sqrt() / half.len() as f64) as f32
}

fn peak(x: &[f32]) -> f32 {
    x.iter().fold(0.0f32, |m, v| m.max(v.abs()))
}

#[test]
fn a_bell_at_plus_12_db_raises_its_band_and_leaves_the_others() {
    let input: Vec<f32> = (0..RATE as usize)
        .map(|i| sine(1000.0, 0.05, i) + sine(8000.0, 0.05, i))
        .collect();
    let output = run(
        "bell",
        &input,
        json!([{ "kind": "bell", "hz": 1000.0, "db": 12.0, "q": 2.0 }]),
    );
    let raised = amplitude_at(&output, 1000.0) / amplitude_at(&input, 1000.0);
    assert!((raised - 3.98).abs() < 0.1, "1 kHz ×{raised}");
    let other = amplitude_at(&output, 8000.0) / amplitude_at(&input, 8000.0);
    assert!((other - 1.0).abs() < 0.05, "8 kHz ×{other}");
}

#[test]
fn a_bell_and_its_negative_cancel_and_no_ops_cuts_the_clip() {
    let input: Vec<f32> = (0..RATE as usize)
        .map(|i| sine(320.0, 0.3, i) + sine(2500.0, 0.2, i))
        .collect();
    let output = run(
        "inverse",
        &input,
        json!([
            { "kind": "bell", "hz": 320.0, "db": 9.0, "q": 1.4 },
            { "kind": "bell", "hz": 320.0, "db": -9.0, "q": 1.4 },
        ]),
    );
    let error = input
        .iter()
        .zip(&output)
        .fold(0.0f32, |m, (a, b)| m.max((a - b).abs()));
    assert!(error < 1e-3, "off by {error}");
    assert_eq!(run("copy", &input, json!([])), input);
}

#[test]
fn the_compressor_brings_the_peaks_down() {
    // a quiet passage, then one 20 dB louder
    let input: Vec<f32> = (0..RATE as usize)
        .map(|i| sine(500.0, if i < RATE as usize / 2 { 0.05 } else { 0.5 }, i))
        .collect();
    let output = run(
        "compressor",
        &input,
        json!([{ "kind": "compressor", "thresholdDb": -20.0, "ratio": 4.0, "attackMs": 1.0, "releaseMs": 100.0 }]),
    );
    let half = RATE as usize / 2;
    // the loud half, past its attack: 14 dB over the threshold comes out 3.5 over, about -16.5 dBFS
    let loud = peak(&output[half + 4800..]);
    assert!(loud < 0.2 && loud > 0.1, "loud peak {loud}");
    // the quiet half, under the threshold, untouched
    assert!((peak(&output[4800..half]) - 0.05).abs() < 0.002);
}

#[test]
fn the_gate_turns_the_quiet_part_down_by_its_range() {
    let input: Vec<f32> = (0..RATE as usize)
        .map(|i| sine(200.0, if i < RATE as usize / 2 { 0.003 } else { 0.3 }, i))
        .collect();
    let output = run(
        "gate",
        &input,
        json!([{ "kind": "gate", "thresholdDb": -30.0, "rangeDb": 40.0, "attackMs": 0.5, "holdMs": 50.0, "releaseMs": 100.0 }]),
    );
    let half = RATE as usize / 2;
    let quiet = peak(&output[..half]) / peak(&input[..half]);
    assert!(quiet < 0.011, "quiet ×{quiet}");
    let loud = peak(&output[half + 4800..]) / peak(&input[half + 4800..]);
    assert!((loud - 1.0).abs() < 0.01, "loud ×{loud}");
}

#[test]
fn a_bad_op_is_the_requests_error() {
    let dir = temp("bad");
    let source = dir.join("in.wav");
    write_wav(source.to_str().unwrap(), &[0.0; 4800], RATE, Format::Pcm16).unwrap();
    let error = render(&json!({
        "path": source, "startS": 0.0, "durationS": 0.1, "out": dir.join("out.wav"), "format": "pcm16",
        "ops": [{ "kind": "bell", "hz": 0.0, "db": 3.0, "q": 1.0 }],
    }))
    .unwrap_err();
    assert!(error.is::<room_acoustics::UserError>());
    std::fs::remove_dir_all(dir).unwrap();
}
