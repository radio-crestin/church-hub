//! `analyzeAudio` against scripts/audio_analyzer.py on the same WAVs (golden data from the Python reference).

mod common;

use room_acoustics::analyzer::{analysis, load_audio, run_analyze_audio};
use common::{golden, golden_path, json_diff};
use serde_json::{json, Value};

fn analyze(kind: &str, audio: &analysis::Audio) -> Value {
    match kind {
        "full" => analysis::full_analysis(audio),
        "fft" => analysis::analyze_fft(audio),
        "rms" => analysis::analyze_rms(audio),
        "feedback" => analysis::detect_feedback(audio),
        "clipping" => analysis::detect_clipping(audio),
        "phase" => analysis::measure_phase_correlation(audio),
        "noise_floor" => analysis::measure_noise_floor(audio),
        "crest_factor" => analysis::measure_crest_factor(audio),
        other => panic!("unknown analysis {other}"),
    }
}

#[test]
fn every_analysis_matches_the_python() {
    let expected = golden("analyzer.json");
    for (name, analyses) in expected.as_object().unwrap() {
        let audio = load_audio(&golden_path(&format!("analyzer-{name}.wav")), None).unwrap();
        for (kind, python) in analyses.as_object().unwrap() {
            let rust = analyze(kind, &audio);
            if let Some(difference) = json_diff(&rust, python, 1e-9, &format!("{name}/{kind}")) {
                panic!("{difference}");
            }
        }
    }
}

#[test]
fn one_channel_of_a_stereo_file() {
    let audio = load_audio(&golden_path("analyzer-band.wav"), Some(1)).unwrap();
    assert_eq!(audio.channels.len(), 1);
    let both = load_audio(&golden_path("analyzer-band.wav"), None).unwrap();
    assert_eq!(audio.channels[0], both.channels[1]);
    // A channel the file doesn't have: all of them, as the Python does.
    assert_eq!(load_audio(&golden_path("analyzer-band.wav"), Some(5)).unwrap().channels.len(), 2);
}

#[test]
fn full_from_a_path_or_from_samples() {
    let file = golden_path("analyzer-band.wav").display().to_string();
    let from_path = run_analyze_audio(&json!({"path": file})).unwrap();
    assert_eq!(from_path["file_info"]["channels"], 2);
    assert!(from_path.get("images").is_none());
    let audio = load_audio(&golden_path("analyzer-band.wav"), None).unwrap();
    let from_samples = run_analyze_audio(&json!({"channels": audio.channels, "sampleRate": audio.sample_rate})).unwrap();
    assert_eq!(from_samples, from_path);
    let left = run_analyze_audio(&json!({"path": golden_path("analyzer-band.wav"), "channel": 0, "analysis": "rms"})).unwrap();
    assert_eq!(left, analysis::analyze_rms(&load_audio(&golden_path("analyzer-band.wav"), Some(0)).unwrap()));
}

#[test]
fn a_missing_file_bad_samples_and_an_unknown_analysis_are_errors() {
    let missing = run_analyze_audio(&json!({"path": "/nowhere/x.wav"})).err().unwrap().to_string();
    assert_eq!(missing, "File not found: /nowhere/x.wav");
    let file = golden_path("analyzer-band.wav").display().to_string();
    assert!(run_analyze_audio(&json!({"path": file, "analysis": "loudness"})).is_err());
    assert!(run_analyze_audio(&json!({"channels": [[0.1, 0.2]], "sampleRate": 48000})).is_err());
    assert!(run_analyze_audio(&json!({"channels": [[0.1, "x"]], "sampleRate": 48000})).is_err());
    assert!(run_analyze_audio(&json!({"channels": [vec![0.0; 100], vec![0.0; 99]], "sampleRate": 48000})).is_err());
}
