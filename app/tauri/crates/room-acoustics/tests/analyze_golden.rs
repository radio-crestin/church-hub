//! `analyze` end to end against the Python on the same captures (golden data from the Python reference): WAVs
//! the Python's simulated measurement made, several manifests (box room with two seats, one seat, phase and
//! magnitude-only calibration with custom options, no room model, a split-level room with a stage monitor),
//! and the Python's results.json for each.

mod common;

use common::*;
use serde_json::Value;
use std::sync::LazyLock;

static GOLDEN: LazyLock<Value> = LazyLock::new(|| golden("analyze.json"));

fn data_dir() -> String {
    golden_path("").to_string_lossy().trim_end_matches('/').to_string()
}

/// The manifest with its relative WAV and calibration paths resolved in tests/golden/data.
fn resolve(manifest: &Value) -> Value {
    let mut m = manifest.clone();
    let data = data_dir();
    for c in m["captures"].as_array_mut().unwrap() {
        let path = format!("{data}/{}", c["irPath"].as_str().unwrap());
        c["irPath"] = Value::String(path);
    }
    if let Some(Value::String(cal)) = m.get("micCalibrationFile").cloned() {
        m["micCalibrationFile"] = Value::String(format!("{data}/{cal}"));
    }
    m
}

fn anonymise(results: &Value, out: &str) -> Value {
    let text = placeholders(&serde_json::to_string(results).unwrap(), &[(out, "<out>"), (&data_dir(), "<data>")]);
    let mut value: Value = serde_json::from_str(&text).unwrap();
    value.as_object_mut().unwrap().shift_remove("createdAt");
    value
}

/// Every difference (path: actual vs expected), numbers compared within `tol`.
fn diffs(actual: &Value, expected: &Value, tol: f64, path: &str, out: &mut Vec<String>) {
    match (actual, expected) {
        (Value::Number(a), Value::Number(e)) => {
            let (a, e) = (a.as_f64().unwrap(), e.as_f64().unwrap());
            if (a - e).abs() > tol {
                out.push(format!("{path}: {a} vs {e}"));
            }
        }
        (Value::Array(a), Value::Array(e)) if a.len() == e.len() => {
            for (i, (x, y)) in a.iter().zip(e).enumerate() {
                diffs(x, y, tol, &format!("{path}[{i}]"), out);
            }
        }
        (Value::Object(a), Value::Object(e)) => {
            // A band's reasonText (the reason's key for the app) is this port's own: the Python has none.
            let keys_a: Vec<&String> = a.keys().filter(|k| *k != "reasonText").collect();
            let keys_e: Vec<&String> = e.keys().collect();
            if keys_a != keys_e {
                out.push(format!("{path}: keys {keys_a:?} vs {keys_e:?}"));
            }
            for (k, v) in e {
                if let Some(x) = a.get(k) {
                    diffs(x, v, tol, &format!("{path}.{k}"), out);
                }
            }
        }
        _ => {
            if actual != expected {
                out.push(format!("{path}: {actual} vs {expected}"));
            }
        }
    }
}

fn case(name: &str) -> &'static Value {
    GOLDEN.as_array().unwrap().iter().find(|c| c["name"] == name).unwrap()
}

/// The Python's results without its plots (this port leaves the images to the UI).
fn expected(name: &str) -> Value {
    let mut results = case(name)["results"].clone();
    results.as_object_mut().unwrap().shift_remove("plots");
    results
}

fn run_case(name: &str) -> Value {
    let dir = temp_dir(&format!("analyze-{name}"));
    let out = dir.to_string_lossy().to_string();
    let mut request = resolve(&case(name)["manifest"]);
    request["outDir"] = Value::String(out.clone());
    let results = room_acoustics::analyze(&request).unwrap();
    let written: Value = serde_json::from_str(&std::fs::read_to_string(dir.join("results.json")).unwrap()).unwrap();
    assert_eq!(written, results, "{name}: results.json");
    anonymise(&results, &out)
}

fn assert_same(got: &Value, expected: &Value, name: &str) {
    let mut found = vec![];
    diffs(got, expected, 0.0, name, &mut found);
    if !found.is_empty() {
        panic!("{} differences:\n{}", found.len(), found.iter().take(60).cloned().collect::<Vec<_>>().join("\n"));
    }
}

fn check(name: &str) {
    assert_same(&run_case(name), &expected(name), name);
}

/// The captures' impulse responses given as samples, or as the sweep recordings they came from, analyse like the WAVs.
#[test]
fn captures_given_as_samples_or_sweep_recordings() {
    use room_acoustics::signals::{stimulus, SweepSpec};
    use room_acoustics::util::read_wav;
    let mut as_samples = resolve(&case("box-one-seat")["manifest"]);
    let spec = SweepSpec { duration_s: 1.0, silence_s: 1.0, ..Default::default() };
    let mut as_recordings = as_samples.clone();
    for (sampled, recorded) in as_samples["captures"].as_array_mut().unwrap().iter_mut().zip(as_recordings["captures"].as_array_mut().unwrap()) {
        let (ir, fs) = read_wav(std::path::Path::new(sampled["irPath"].as_str().unwrap())).unwrap();
        let played = stimulus(&spec, fs);
        let mut recording = room_acoustics::dsp::fftconvolve(&played, &ir);
        recording.truncate(played.len());
        for (entry, key, samples) in [(&mut *sampled, "ir", &ir), (&mut *recorded, "recording", &recording)] {
            let entry = entry.as_object_mut().unwrap();
            entry.shift_remove("irPath");
            entry.insert(key.into(), serde_json::json!(samples));
            entry.insert("sampleRate".into(), serde_json::json!(fs));
        }
        // Its arrival found in the deconvolved IR, not given.
        recorded.as_object_mut().unwrap().shift_remove("arrivalMs");
        recorded["sweep"] = serde_json::json!({"durationS": 1.0, "silenceS": 1.0});
        recorded["irSeconds"] = serde_json::json!(ir.len() as f64 / fs as f64);
    }
    let strip = |mut v: Value| {
        v.as_object_mut().unwrap().shift_remove("createdAt");
        v
    };
    let from_samples = strip(room_acoustics::analyze(&as_samples).unwrap());
    let mut expected = expected("box-one-seat");
    let calibration = std::mem::take(&mut expected["calibration"]);
    let mut got = from_samples.clone();
    got["calibration"] = Value::Null;
    expected["calibration"] = Value::Null;
    assert_same(&got, &expected, "samples");
    assert_eq!(from_samples["calibration"]["applied"], calibration["applied"]);

    let from_recordings = strip(room_acoustics::analyze(&as_recordings).unwrap());
    // A recording's peak-to-noise is read from the IR deconvolved here; an IR given as is keeps none.
    let snr = |r: &Value, sid: &str| r["speakers"][sid]["positions"].as_object().unwrap().values().next().unwrap().get("irSnrDb").cloned();
    for sid in from_samples["speakers"].as_object().unwrap().keys() {
        assert_eq!(snr(&from_samples, sid), None, "{sid}");
        let broadband = snr(&from_recordings, sid).and_then(|s| s["broadband"].as_f64());
        assert!(broadband.is_some_and(|db| db > 20.0), "{sid}: {broadband:?}");
    }
    for (sid, speaker) in from_samples["speakers"].as_object().unwrap() {
        let arrival = |r: &Value| r["speakers"][sid]["positions"].as_object().unwrap().values().next().unwrap()["arrivalMs"].as_f64().unwrap();
        let (a, b) = (arrival(&from_samples), arrival(&from_recordings));
        assert!((a - b).abs() < 0.05, "{sid}: arrival {a} ms from the IR, {b} ms from the recording");
        assert_eq!(speaker["polarity"], from_recordings["speakers"][sid]["polarity"], "{sid}: polarity");
    }
}

#[test]
fn a_capture_without_an_impulse_response_is_a_user_error() {
    let request = serde_json::json!({"captures": [{"speakerId": "l", "micPositionId": "seat"}]});
    let error = room_acoustics::analyze(&request).unwrap_err();
    assert!(error.downcast_ref::<room_acoustics::UserError>().is_some(), "{error}");
    let short = serde_json::json!({"captures": [{"speakerId": "l", "micPositionId": "seat", "ir": [1.0, 0.0], "sampleRate": 48000}]});
    assert!(room_acoustics::analyze(&short).unwrap_err().to_string().contains("too short"));
}

#[test]
fn box_room_two_seats() {
    check("box");
}

#[test]
fn box_room_one_seat() {
    check("box-one-seat");
}

#[test]
fn box_room_with_phase_calibration() {
    check("box-phase-cal");
}

#[test]
fn box_room_with_magnitude_calibration_and_options() {
    check("box-magnitude-cal");
}

#[test]
fn captures_without_a_room() {
    check("no-room");
}

#[test]
fn split_level_room_with_a_stage_monitor() {
    check("split-level");
}
