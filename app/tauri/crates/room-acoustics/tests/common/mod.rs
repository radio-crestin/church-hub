//! Helpers shared by the integration tests: golden data and fixture paths, float comparisons.
#![allow(dead_code)]

use serde_json::Value;
use std::path::PathBuf;

pub fn crate_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

/// tests/fixtures/<name>: the Python reference's room fixtures.
pub fn python_fixture(name: &str) -> PathBuf {
    crate_dir().join("tests/fixtures").join(name)
}

pub fn golden_path(name: &str) -> PathBuf {
    crate_dir().join("tests/golden/data").join(name)
}

pub fn golden(name: &str) -> Value {
    let text = std::fs::read_to_string(golden_path(name)).unwrap_or_else(|e| panic!("{name}: {e}"));
    serde_json::from_str(&text).unwrap()
}

pub fn floats(v: &Value) -> Vec<f64> {
    v.as_array().expect("array").iter().map(|x| x.as_f64().unwrap_or(f64::NAN)).collect()
}

/// Every value within `tol` times the largest expected magnitude (FFT and IIR rounding scale with the signal).
pub fn assert_close(actual: &[f64], expected: &[f64], tol: f64, what: &str) {
    assert_eq!(actual.len(), expected.len(), "{what}: length");
    let scale = expected.iter().fold(0.0f64, |m, v| m.max(v.abs())).max(1e-300);
    for (i, (a, e)) in actual.iter().zip(expected).enumerate() {
        assert!((a - e).abs() <= tol * scale, "{what}[{i}]: {a} vs {e} (scale {scale})");
    }
}

pub fn every(values: &[f64], step: usize) -> Vec<f64> {
    values.iter().step_by(step).copied().collect()
}

/// JSON equal to `expected`, numbers within `tol` (absolute, or relative for magnitudes above 1).
/// Returns the first difference as "path: actual vs expected".
pub fn json_diff(actual: &Value, expected: &Value, tol: f64, path: &str) -> Option<String> {
    match (actual, expected) {
        (Value::Number(a), Value::Number(e)) => {
            let (a, e) = (a.as_f64().unwrap(), e.as_f64().unwrap());
            ((a - e).abs() > tol * e.abs().max(1.0)).then(|| format!("{path}: {a} vs {e}"))
        }
        (Value::Array(a), Value::Array(e)) => {
            if a.len() != e.len() {
                return Some(format!("{path}: length {} vs {}", a.len(), e.len()));
            }
            a.iter().zip(e).enumerate().find_map(|(i, (x, y))| json_diff(x, y, tol, &format!("{path}[{i}]")))
        }
        (Value::Object(a), Value::Object(e)) => {
            let keys_a: Vec<&String> = a.keys().collect();
            let keys_e: Vec<&String> = e.keys().collect();
            if keys_a != keys_e {
                return Some(format!("{path}: keys {keys_a:?} vs {keys_e:?}"));
            }
            e.iter().find_map(|(k, v)| json_diff(&a[k], v, tol, &format!("{path}.{k}")))
        }
        _ => (actual != expected).then(|| format!("{path}: {actual} vs {expected}")),
    }
}

pub fn assert_json_close(actual: &Value, expected: &Value, tol: f64, what: &str) {
    if let Some(diff) = json_diff(actual, expected, tol, what) {
        panic!("{diff}");
    }
}

/// simulate.add_impulse: a band-limited (windowed-sinc) impulse at a fractional sample position.
pub fn add_impulse(h: &mut [f64], position: f64, amplitude: f64) {
    let taps = 32i64;
    let centre = position.floor() as i64;
    let count = (2 * taps + 1) as usize;
    // np.hanning(count + 2)[1:-1]
    let m = (count + 2) as f64;
    for (k, idx) in (centre - taps..=centre + taps).enumerate() {
        if idx < 0 || idx as usize >= h.len() {
            continue;
        }
        let offset = idx as f64 - position;
        let sinc = if offset == 0.0 { 1.0 } else { (std::f64::consts::PI * offset).sin() / (std::f64::consts::PI * offset) };
        let n = 1.0 - m + 2.0 * (k + 1) as f64;
        let hann = 0.5 + 0.5 * (std::f64::consts::PI * n / (m - 1.0)).cos();
        h[idx as usize] += amplitude * sinc * hann;
    }
}

pub const FS: u32 = 48000;

/// The Python tests' impulse(delay_ms, amplitude, length_s).
pub fn impulse(delay_ms: f64, amplitude: f64, length_s: f64) -> Vec<f64> {
    let mut h = vec![0.0; (length_s * FS as f64) as usize];
    add_impulse(&mut h, delay_ms / 1000.0 * FS as f64, amplitude);
    h
}

/// Play a sweep through IR h and deconvolve it back, exactly as a capture does (the Python tests' measure_ir).
pub fn measure_ir(h: &[f64], seconds: f64) -> Vec<f64> {
    use room_acoustics::signals::{deconvolve, stimulus, SweepSpec};
    let spec = SweepSpec { duration_s: 2.0, silence_s: seconds, level_dbfs: -20.0, ..Default::default() };
    let played = stimulus(&spec, FS);
    let mut recorded = room_acoustics::dsp::fftconvolve(&played, h);
    recorded.truncate(played.len());
    deconvolve(&recorded, &spec, FS, None)
}

pub fn temp_dir(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("room-acoustics-tests-{}-{name}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

/// A result's JSON text with each folder replaced by its placeholder, paths compared as on Unix: on Windows they come
/// back with backslashes (escaped in the JSON) and the fixtures' with mixed separators, so a plain replace matched
/// nothing and every path differed.
#[allow(dead_code)]
pub fn placeholders(json_text: &str, dirs: &[(&str, &str)]) -> String {
    let unix = |p: &str| p.replace('\\', "/").trim_end_matches('/').to_string();
    let mut text = json_text.replace("\\\\", "/");
    for (dir, name) in dirs {
        let dir = unix(dir);
        text = text.replace(&format!("{dir}/"), &format!("{name}/")).replace(&dir, name);
    }
    text
}
