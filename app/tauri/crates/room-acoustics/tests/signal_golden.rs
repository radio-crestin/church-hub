//! signals, timing, spectrum, reverb (and the IR's peak-to-noise), crossover, peq and profiles against the Python on the same inputs
//! (golden data from the Python reference). Rust rebuilds the input IRs itself (sweep, impulse, filters), so these
//! tests cover the whole chain. Tolerances:
//! - sweep and IR samples: 1e-9 of the peak (sin of a phase reaching ~1e4 rad, and FFT convolutions of
//!   150k-sample signals, round differently in numpy/pocketfft and Rust/rustfft);
//! - dB curves: 1e-7 dB (relative power errors ~1e-12 near deep notches);
//! - RT60/arrival/error values: 1e-7 relative; anything rounded for the JSON must be identical.

mod common;

use room_acoustics::crossover::align;
use room_acoustics::filters::{apply_biquad, linkwitz_riley};
use room_acoustics::peq::{design_peq, PeqOptions};
use room_acoustics::profiles::{crossover_from_profiles, profile_problems};
use room_acoustics::reverb::{band_rt60, ir_snr};
use room_acoustics::signals::{exp_sweep, inverse_filter, stimulus, SweepSpec};
use room_acoustics::spectrum::{gated_response_db, log_grid, response_db, transfer_function, variable_smoothing_db};
use room_acoustics::timing::arrival;
use room_acoustics::util::read_wav;
use common::*;
use serde_json::{json, Value};
use std::sync::LazyLock;

static GOLDEN: LazyLock<Value> = LazyLock::new(|| golden("signal.json"));

fn step() -> usize {
    GOLDEN["step"].as_u64().unwrap() as usize
}

fn timing_irs() -> Vec<(&'static str, Vec<f64>)> {
    let fs = FS as f64;
    let direct = linkwitz_riley(&impulse(10.0, 1.0, 0.5), 100.0, "lowpass", fs).unwrap();
    let resonance: Vec<f64> = apply_biquad(&impulse(40.0, 1.0, 0.5), "PEQ", 45.0, 15.0, 8.0, fs).unwrap().iter().map(|v| 2.5 * v).collect();
    let resonance = linkwitz_riley(&resonance, 100.0, "lowpass", fs).unwrap();
    let sub: Vec<f64> = direct.iter().zip(&resonance).map(|(a, b)| -(a + b)).collect();
    let two: Vec<f64> = impulse(3.0, 1.0, 0.5).iter().zip(impulse(3.4, -0.8, 0.5)).map(|(a, b)| a + b).collect();
    vec![
        ("delay-7.3", measure_ir(&impulse(7.3, 1.0, 0.5), 1.0)),
        ("inverted-4", measure_ir(&impulse(4.0, -1.0, 0.5), 1.0)),
        ("sub", sub),
        ("two-paths", two),
    ]
}

#[test]
fn sweep_stimulus_and_deconvolution_match_python() {
    let g = &GOLDEN["signals"];
    let spec = SweepSpec { duration_s: 2.0, silence_s: 1.0, level_dbfs: -20.0, ..Default::default() };
    let sweep = exp_sweep(&spec, FS);
    assert_close(&every(&sweep, step()), &floats(&g["sweep"]), 1e-9, "sweep");
    assert_close(&every(&inverse_filter(&sweep, &spec, FS), step()), &floats(&g["inverse"]), 1e-9, "inverse");
    let played = stimulus(&spec, FS);
    assert_eq!(played.len() as u64, g["stimulusLength"].as_u64().unwrap());
    assert_close(&every(&played, step()), &floats(&g["stimulus"]), 1e-9, "stimulus");
    let ir = measure_ir(&impulse(7.3, 1.0, 0.5), 1.0);
    assert_eq!(ir.len() as u64, g["irLength"].as_u64().unwrap());
    assert_close(&ir[..4000], &floats(&g["ir"]), 1e-9, "ir");
}

#[test]
fn arrival_matches_python() {
    for (name, ir) in timing_irs() {
        let mut expected = GOLDEN["timing"][name].clone();
        let mut got = arrival(&ir, FS, None).to_json();
        // The polarity's sign exactly, its confidence to the two decimals the analysis reports: the band-pass it
        // is read through differs from scipy's in the last digits, and a clean impulse's 0.995 reads 1.0 here.
        // (The data had the sign alone, from before the confidence: the timing cases were regenerated.)
        let (p, e) = (got.as_object_mut().unwrap().shift_remove("polarity").unwrap(), expected.as_object_mut().unwrap().shift_remove("polarity").unwrap());
        assert_eq!(p["sign"], e["sign"], "{name}: polarity sign");
        let (pc, ec) = (p["confidence"].as_f64().unwrap(), e["confidence"].as_f64().unwrap());
        assert!((pc - ec).abs() <= 0.01, "{name}: polarity confidence {pc} vs {ec}");
        assert_json_close(&got, &expected, 1e-7, name);
    }
}

#[test]
fn responses_match_python() {
    let g = &GOLDEN["spectrum"];
    let grid = log_grid(20.0, 20000.0, 24);
    assert_close(&grid, &floats(&g["grid"]), 1e-15, "grid");
    assert_close(&log_grid(20.0, 300.0, 24), &floats(&g["gridLow"]), 1e-15, "gridLow");
    assert_close(&log_grid(20.0, 20000.0, 48), &floats(&g["gridFine"]), 1e-15, "gridFine");
    let mode = apply_biquad(&impulse(5.0, 1.0, 1.0), "PEQ", 45.0, 10.0, 6.0, FS as f64).unwrap();
    let db_close = |a: &[f64], e: &Value, what: &str| {
        let e = floats(e);
        assert_eq!(a.len(), e.len());
        for (i, (x, y)) in a.iter().zip(&e).enumerate() {
            assert!((x - y).abs() < 1e-7, "{what}[{i}]: {x} vs {y}");
        }
    };
    db_close(&response_db(&mode, FS, &grid, 24.0), &g["mode24"], "mode24");
    db_close(&response_db(&mode, FS, &grid, 6.0), &g["mode6"], "mode6");
    let ir = measure_ir(&impulse(7.3, 1.0, 0.5), 1.0);
    let (freqs, spectrum) = transfer_function(&ir, FS, 0.5);
    db_close(&variable_smoothing_db(&freqs, &spectrum, &grid, 6.0, 250.0, 3.0), &g["variable"], "variable");
    let peak = room_acoustics::dsp::stats::argmax(&ir.iter().map(|v| v.abs()).collect::<Vec<_>>());
    let (gated, valid) = gated_response_db(&ir, FS, peak, &grid, 6.0, 5.0);
    db_close(&gated, &g["gated"], "gated");
    assert_eq!(valid, g["gatedValidAbove"].as_f64().unwrap());
}

#[test]
fn rt60_matches_python() {
    for case in GOLDEN["reverb"].as_array().unwrap() {
        let (h, fs) = read_wav(&golden_path(case["wav"].as_str().unwrap())).unwrap();
        assert_json_close(&band_rt60(&h, fs, 0).to_json(), &case["result"], 1e-7, case["wav"].as_str().unwrap());
        assert_json_close(&band_rt60(&h, fs, 2400).to_json(), &case["fromPeak"], 1e-7, "fromPeak");
    }
}

/// The capture's peak-to-noise: decays, one with a tone ringing ahead of its direct sound, a sub's (bands it doesn't
/// play), the sweep's band limits. dB within 1e-6 (filtfilt of a second of samples, rounded differently).
#[test]
fn ir_snr_matches_python() {
    for case in GOLDEN["irSnr"].as_array().unwrap() {
        let wav = case["wav"].as_str().unwrap();
        let (h, fs) = read_wav(&golden_path(wav)).unwrap();
        let index = |key: &str| case[key].as_u64().unwrap() as usize;
        let snr = ir_snr(&h, fs, index("peakIndex"), index("onsetIndex"), case["f1"].as_f64().unwrap(), case["f2"].as_f64().unwrap());
        let expected = &case["result"];
        assert!((snr.broadband.unwrap() - expected["broadband"].as_f64().unwrap()).abs() < 1e-6, "{wav}: broadband {:?} vs {}", snr.broadband, expected["broadband"]);
        let bands: Vec<(&String, f64)> = expected["bands"].as_object().unwrap().iter().map(|(b, db)| (b, db.as_f64().unwrap())).collect();
        assert_eq!(snr.bands.iter().map(|(b, _)| b).collect::<Vec<_>>(), bands.iter().map(|(b, _)| *b).collect::<Vec<_>>(), "{wav}: bands");
        for ((band, db), (_, want)) in snr.bands.iter().zip(&bands) {
            assert!((db - want).abs() < 1e-6, "{wav} {band} Hz: {db} vs {want}");
        }
        assert_eq!(json!(snr.unplayed), expected["unplayed"], "{wav}: unplayed");
    }
}

#[test]
fn crossover_alignment_matches_python() {
    let fs = FS as f64;
    let main = linkwitz_riley(&impulse(5.0, 1.0, 0.5), 90.0, "highpass", fs).unwrap();
    let sub = linkwitz_riley(&impulse(9.0, 1.0, 0.5), 90.0, "lowpass", fs).unwrap();
    let sub2: Vec<f64> = linkwitz_riley(&impulse(6.3, 1.0, 0.5), 90.0, "lowpass", fs).unwrap().iter().map(|v| -v).collect();
    let main2 = linkwitz_riley(&impulse(6.0, 1.0, 0.5), 90.0, "highpass", fs).unwrap();
    let cases = GOLDEN["crossover"].as_array().unwrap();
    assert_json_close(&align(&[(&main, &sub)], FS, 90.0).unwrap(), &cases[0]["result"], 1e-9, "one pair");
    assert_json_close(&align(&[(&main, &sub2), (&main2, &sub)], FS, 80.0).unwrap(), &cases[1]["result"], 1e-9, "two pairs");
}

#[test]
fn peq_designs_match_python() {
    let g = &GOLDEN["peq"];
    let grid = floats(&g["grid"]);
    assert_close(&log_grid(20.0, 20000.0, 24), &grid, 1e-15, "grid");
    for (k, case) in g["cases"].as_array().unwrap().iter().enumerate() {
        let options = PeqOptions::from_json(&case["options"]);
        let band = floats(&case["refBand"]);
        let result = design_peq(&grid, &floats(&case["response"]), case["transition"].as_f64().unwrap(), &floats(&case["nulls"]), &options, (band[0], band[1]), 48000.0);
        let got = result.to_json();
        let expected = &case["result"];
        // Bands are rounded for the JSON: identical; curves and errors within float noise.
        assert_eq!(got["bands"], expected["bands"], "case {k}");
        assert_json_close(&got, expected, 1e-7, &format!("case {k}"));
    }
}

#[test]
fn profile_checks_match_python() {
    let g = &GOLDEN["profiles"];
    let speakers = g["speakers"].as_array().unwrap();
    let by_name = |name: &Value| speakers.iter().find(|s| s["name"] == *name).unwrap();
    for case in g["crossovers"].as_array().unwrap() {
        let got = crossover_from_profiles(by_name(&case[0]), by_name(&case[1])).unwrap_or(Value::Null);
        assert_eq!(got, case[2], "{case}");
    }
    for case in g["problems"].as_array().unwrap() {
        let speaker = by_name(&case[0]);
        let got = profile_problems(speaker, case[0].as_str().unwrap(), case[1].as_f64().unwrap());
        assert_eq!(json!(got), case[2], "{case}");
    }
}
