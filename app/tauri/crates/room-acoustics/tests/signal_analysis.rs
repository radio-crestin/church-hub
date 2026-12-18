//! scripts/tests/test_room_acoustics.py's signal-analysis checks: known delays, polarity, RT60, crossover
//! alignment, EQ rules, datasheet checks, calibration parsing and shared outputs are recovered within the same
//! tolerances as the Python tests.

mod common;

use room_acoustics::analyze::Analysis;
use room_acoustics::calibration::parse_calibration_text;
use room_acoustics::crossover::align;
use room_acoustics::dsp::rng::Rng;
use room_acoustics::filters::{apply_biquad, biquad_db, linkwitz_riley};
use room_acoustics::peq::{design_peq, PeqOptions};
use room_acoustics::profiles::{crossover_from_profiles, profile_problems};
use room_acoustics::reverb::band_rt60;
use room_acoustics::spectrum::log_grid;
use room_acoustics::timing::arrival;
use common::*;
use serde_json::{json, Map, Value};

fn approx(actual: f64, expected: f64, abs: f64) -> bool {
    (actual - expected).abs() <= abs
}

#[test]
fn sweep_deconvolution_recovers_a_known_delay() {
    let ir = measure_ir(&impulse(7.3, 1.0, 0.5), 1.0);
    assert!(approx(arrival(&ir, FS, None).peak_ms, 7.3, 0.1));
}

#[test]
fn inverted_polarity_is_detected() {
    assert_eq!(arrival(&measure_ir(&impulse(4.0, 1.0, 0.5), 1.0), FS, None).polarity.sign, "normal");
    assert_eq!(arrival(&measure_ir(&impulse(4.0, -1.0, 0.5), 1.0), FS, None).polarity.sign, "inverted");
}

#[test]
fn sub_arrival_is_the_direct_sound_not_a_later_mode_build_up() {
    let fs = FS as f64;
    let direct = linkwitz_riley(&impulse(10.0, 1.0, 0.5), 100.0, "lowpass", fs).unwrap();
    let resonance: Vec<f64> = apply_biquad(&impulse(40.0, 1.0, 0.5), "PEQ", 45.0, 15.0, 8.0, fs).unwrap().iter().map(|v| 2.5 * v).collect();
    let resonance = linkwitz_riley(&resonance, 100.0, "lowpass", fs).unwrap();
    let sub: Vec<f64> = direct.iter().zip(&resonance).map(|(a, b)| -(a + b)).collect();
    let timing = arrival(&sub, FS, None);
    assert!(timing.low_frequency);
    assert!(timing.peak_ms < 25.0);
    assert_eq!(timing.polarity.sign, "inverted");
}

#[test]
fn rt60_is_recovered() {
    for rt60 in [0.3, 0.8] {
        let mut rng = Rng::new(3);
        let n = (2.5 * rt60 * FS as f64 + 0.2 * FS as f64) as usize;
        let decay = rng.standard_normal(n);
        let noise = rng.standard_normal(n);
        let mut h: Vec<f64> = (0..n).map(|i| decay[i] * 10f64.powf(-3.0 * (i as f64 / FS as f64) / rt60) + noise[i] * 1e-5).collect();
        h[0] = 5.0;
        let result = band_rt60(&h, FS, 0);
        let broadband = result.broadband.rt60.unwrap();
        let band = result.band("1000").unwrap().rt60.unwrap();
        assert!((broadband / rt60 - 1.0).abs() <= 0.15, "{rt60}: broadband {broadband}");
        assert!((band / rt60 - 1.0).abs() <= 0.15, "{rt60}: 1 kHz {band}");
    }
}

#[test]
fn speaker_profile_checks() {
    let main = json!({"name": "Main L", "role": "main-left", "profile": {"frequencyRangeStated": "65 Hz - 20 kHz"}});
    let sub = json!({"name": "Sub", "role": "sub", "profile": {"frequencyRange3Db": {"minHz": 35, "maxHz": 90}}});
    assert_eq!(
        crossover_from_profiles(&main, &sub),
        Some(json!({"suggestedHz": 90, "reason": "Main L is specified down to 65 Hz (stated); Sub only reaches 90 Hz"}))
    );
    assert!(profile_problems(&main, "Main L", 120.0)[0]["message"].as_str().unwrap().contains("low-cut"));
    assert!(profile_problems(&main, "Main L", 70.0).is_empty());
}

fn db(kind: &str, f: f64, gain: f64, q: f64, freqs: &[f64]) -> Vec<f64> {
    biquad_db(kind, f, gain, q, freqs, 48000.0).unwrap()
}

#[test]
fn peq_cuts_peaks_but_never_fills_nulls_or_boosts_outside_the_passband() {
    let grid = log_grid(20.0, 20000.0, 24);
    let mut response = vec![0.0; grid.len()];
    for curve in [db("PEQ", 60.0, 9.0, 5.0, &grid), db("PEQ", 120.0, -18.0, 8.0, &grid), db("HShv", 8000.0, -4.0, 0.7, &grid)] {
        response.iter_mut().zip(curve).for_each(|(r, c)| *r += c);
    }
    for (r, f) in response.iter_mut().zip(&grid) {
        if *f < 50.0 {
            *r -= 30.0 * (50.0 / f).log2(); // speaker roll-off below 50 Hz
        }
    }
    let options = PeqOptions { max_bands: 6, ..Default::default() };
    let peq = design_peq(&grid, &response, 250.0, &[120.0], &options, (200.0, 2000.0), 48000.0);
    assert!(peq.bands.iter().any(|(b, _)| b.gain_db < -4.0 && (b.freq_hz / 60.0 - 1.0).abs() <= 0.1));
    for (band, _) in peq.bands.iter().filter(|(b, _)| b.gain_db > 0.0) {
        assert!(band.gain_db <= 3.0 && band.q <= 1.0 && band.kind != "LShv");
        assert!(db(&band.kind, band.freq_hz, band.gain_db, band.q, &[120.0])[0] <= 1.0);
        assert!(db(&band.kind, band.freq_hz, band.gain_db, band.q, &[30.0])[0] <= 1.0);
    }
    assert!(peq.rms_error_after_db < peq.rms_error_before_db);
}

#[test]
fn boosts_never_stack_past_three_db() {
    let grid = log_grid(20.0, 20000.0, 24);
    let response = db("PEQ", 100.0, -12.0, 0.7, &grid); // wide deep hole that several boosts would chase
    let peq = design_peq(&grid, &response, 68.0, &[], &PeqOptions::default(), (200.0, 2000.0), 48000.0);
    let mut total = vec![0.0; grid.len()];
    for (b, _) in peq.bands.iter().filter(|(b, _)| b.gain_db > 0.0) {
        total.iter_mut().zip(db(&b.kind, b.freq_hz, b.gain_db, b.q, &grid)).for_each(|(t, v)| *t += v);
    }
    assert!(total.iter().all(|v| *v <= 3.1));
}

#[test]
fn crossover_alignment_recovers_an_injected_sub_delay() {
    let fs = FS as f64;
    let main = linkwitz_riley(&impulse(5.0, 1.0, 0.5), 90.0, "highpass", fs).unwrap();
    let sub = linkwitz_riley(&impulse(9.0, 1.0, 0.5), 90.0, "lowpass", fs).unwrap();
    let result = align(&[(&main, &sub)], FS, 90.0).unwrap();
    assert_eq!(result["invertSub"], json!(false));
    assert!(approx(result["subDelayMs"].as_f64().unwrap(), -4.0, 0.5));
    assert!(result["sumGainDb"].as_f64().unwrap() > 0.0);
}

#[test]
fn a_crossover_with_no_band_around_it_is_a_user_error() {
    let fs = FS as f64;
    let main = linkwitz_riley(&impulse(5.0, 1.0, 0.5), 90.0, "highpass", fs).unwrap();
    let sub = linkwitz_riley(&impulse(9.0, 1.0, 0.5), 90.0, "lowpass", fs).unwrap();
    for crossover in [0.1, f64::NAN] {
        let error = align(&[(&main, &sub)], FS, crossover).unwrap_err();
        assert!(error.downcast_ref::<room_acoustics::UserError>().is_some(), "{error}");
    }
}

#[test]
fn calibration_file_parsing_and_application() {
    let text = "\"Sens Factor =-1.25dB, SERNO: 7001234\"\n* freq dB phase\n20 -2.0 0\n1000 0.0 0\n10000 3.0 0\n";
    let cal = parse_calibration_text(text, None, Map::new()).unwrap();
    assert_eq!(cal.sensitivity_db, Some(-1.25));
    assert_eq!(cal.summary()["points"], json!(3));
    let corrected = cal.apply(&[20.0, 1000.0, 10000.0], &[0.0, 0.0, 0.0]);
    for (c, e) in corrected.iter().zip([2.0, 0.0, -3.0]) {
        assert!(approx(*c, e, 1e-9));
    }
}

#[test]
fn speakers_sharing_one_output_are_flagged_when_they_need_different_corrections() {
    let bus3 = json!({"key": "x32-a|bus|3", "label": "Bus 3 'Wedges'"});
    let speaker = |id: &str, name: &str, x: f64, y: f64| {
        (id.to_string(), json!({"id": id, "name": name, "role": "monitor", "position": {"x": x, "y": y, "z": 0.3}, "output": bus3}))
    };
    let mut speakers: Map<String, Value> =
        [speaker("w1", "Wedge 1", 1.0, 4.0), speaker("w2", "Wedge 2", 3.0, 4.0), speaker("w3", "Wedge 3", 2.0, 2.0)].into_iter().collect();
    let mics: Map<String, Value> = [("perf".to_string(), json!({"id": "perf", "position": {"x": 2, "y": 5, "z": 1.6}}))].into_iter().collect();
    let r = json!({"name": "Wedge 1", "primaryMicPositionId": "perf"});
    let r = r.as_object().unwrap();
    let problems = Analysis::shared_output_problems(&speakers, &mics, "w1", r);
    let [problem] = problems.as_slice() else { panic!("one problem expected: {problems:?}") };
    let message = problem["message"].as_str().unwrap();
    assert!(problem["kind"] == "shared-output" && problem["severity"] == "medium");
    assert!(message.contains("Wedge 3") && message.contains("different delays"));
    assert!(message.contains("separate outputs"));
    speakers.shift_remove("w3");
    let fine = Analysis::shared_output_problems(&speakers, &mics, "w1", r);
    assert_eq!(fine.len(), 1);
    assert_eq!(fine[0]["severity"], "low");
}
