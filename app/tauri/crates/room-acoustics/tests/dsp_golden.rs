//! The dsp primitives against numpy/scipy on the same inputs (golden data from the Python reference).
//! Tolerances are relative to the largest expected value: 1e-12 for FFT-based results (different FFT
//! libraries round differently, ~1e-15 per butterfly) and 1e-9 for IIR filters, whose rounding is fed back
//! through poles close to the unit circle (a 44 Hz 4th-order lowpass at 48 kHz).

mod common;

use room_acoustics::dsp::filter::{butter, lfilter, sosfilt, sosfilt_zi, sosfiltfilt, Band};
use room_acoustics::dsp::fft::{irfft, rfft};
use room_acoustics::dsp::nelder_mead::{minimize, Options};
use room_acoustics::dsp::peaks::{find_peaks, peak_widths, PeakOptions};
use room_acoustics::dsp::{fftconvolve, hilbert, stats};
use common::*;
use serde_json::Value;

struct Golden {
    data: Value,
    x: Vec<f64>,
    fs: f64,
    step: usize,
}

fn load() -> Golden {
    let data = golden("dsp.json");
    let x = floats(&data["x"]);
    let fs = data["fs"].as_f64().unwrap();
    let step = data["step"].as_u64().unwrap() as usize;
    Golden { data, x, fs, step }
}

fn band(design: &Value) -> Band {
    let freqs = floats(&design["freqs"]);
    match design["kind"].as_str().unwrap() {
        "lowpass" => Band::Lowpass(freqs[0]),
        "highpass" => Band::Highpass(freqs[0]),
        _ => Band::Bandpass(freqs[0], freqs[1]),
    }
}

#[test]
fn butter_sections_match_scipy() {
    let g = load();
    for design in g.data["butter"].as_array().unwrap() {
        let sos = butter(design["order"].as_u64().unwrap() as usize, band(design), g.fs);
        let expected: Vec<Vec<f64>> = design["sos"].as_array().unwrap().iter().map(floats).collect();
        assert_eq!(sos.len(), expected.len(), "{design:?}");
        for (s, e) in sos.iter().zip(&expected) {
            assert_close(s, e, 1e-12, &format!("sos {}", design["freqs"]));
        }
        let zi: Vec<f64> = sosfilt_zi(&sos).concat();
        assert_close(&zi, &design["zi"].as_array().unwrap().iter().flat_map(floats).collect::<Vec<_>>(), 1e-10, "zi");
    }
}

#[test]
fn sosfilt_and_sosfiltfilt_match_scipy() {
    let g = load();
    for design in g.data["butter"].as_array().unwrap() {
        let sos = butter(design["order"].as_u64().unwrap() as usize, band(design), g.fs);
        let what = format!("{} {}", design["kind"], design["freqs"]);
        assert_close(&every(&sosfilt(&sos, &g.x), g.step), &floats(&design["sosfilt"]), 1e-9, &what);
        assert_close(&every(&sosfiltfilt(&sos, &g.x), g.step), &floats(&design["sosfiltfilt"]), 1e-9, &what);
    }
}

#[test]
fn lfilter_matches_scipy() {
    let g = load();
    let case = &g.data["lfilter"];
    let y = lfilter(&floats(&case["b"]), &floats(&case["a"]), &g.x);
    assert_close(&every(&y, g.step), &floats(&case["y"]), 1e-10, "lfilter");
}

#[test]
fn ffts_hilbert_and_convolution_match_numpy() {
    let g = load();
    for case in g.data["rfft"].as_array().unwrap() {
        let n = case["n"].as_u64().unwrap() as usize;
        let spectrum = rfft(&g.x, n);
        let re: Vec<f64> = spectrum.iter().map(|c| c.re).collect();
        let im: Vec<f64> = spectrum.iter().map(|c| c.im).collect();
        assert_close(&every(&re, g.step), &floats(&case["re"]), 1e-12, "rfft re");
        assert_close(&every(&im, g.step), &floats(&case["im"]), 1e-12, "rfft im");
        assert_close(&every(&irfft(&spectrum, n), g.step), &floats(&case["irfft"]), 1e-12, "irfft");
    }
    for case in g.data["hilbert"].as_array().unwrap() {
        let n = case["n"].as_u64().unwrap() as usize;
        let analytic = hilbert(&g.x[..n]);
        let re: Vec<f64> = analytic.iter().map(|c| c.re).collect();
        let im: Vec<f64> = analytic.iter().map(|c| c.im).collect();
        assert_close(&every(&re, g.step), &floats(&case["re"]), 1e-12, "hilbert re");
        assert_close(&every(&im, g.step), &floats(&case["im"]), 1e-12, "hilbert im");
    }
    let conv = &g.data["fftconvolve"];
    let y = fftconvolve(&g.x, &floats(&conv["b"]));
    assert_close(&every(&y, g.step), &floats(&conv["y"]), 1e-12, "fftconvolve");
}

#[test]
fn find_peaks_and_widths_match_scipy() {
    let g = load();
    let peaks = &g.data["peaks"];
    let x = floats(&peaks["x"]);
    for case in peaks["cases"].as_array().unwrap() {
        let o = &case["options"];
        let options = PeakOptions { height: o["height"].as_f64(), distance: o["distance"].as_f64(), prominence: o["prominence"].as_f64() };
        let found = find_peaks(&x, &options);
        let expected: Vec<usize> = case["indices"].as_array().unwrap().iter().map(|v| v.as_u64().unwrap() as usize).collect();
        assert_eq!(found.indices, expected, "{o}");
        if let Some(p) = case.get("prominences") {
            assert_close(&found.prominences, &floats(p), 1e-14, "prominences");
        }
    }
    for case in peaks["widths"].as_array().unwrap() {
        let idx: Vec<usize> = case["peaks"].as_array().unwrap().iter().map(|v| v.as_u64().unwrap() as usize).collect();
        let widths = peak_widths(&x, &idx, case["rel_height"].as_f64().unwrap());
        assert_close(&widths.widths, &floats(&case["widths"]), 1e-12, "widths");
    }
}

#[test]
fn nelder_mead_takes_scipys_steps() {
    let g = load();
    let rosen = |p: &[f64]| (1.0 - p[0]).powi(2) + 100.0 * (p[1] - p[0] * p[0]).powi(2) + 0.5 * (p[2] - 1.5).abs();
    let clamped = |p: &[f64]| {
        let q: Vec<f64> = p.iter().map(|v| v.clamp(-1.0, 2.0)).collect();
        (q[0] - 1.2).powi(2) + (q[1] + 0.3).powi(2) + (q[2] * 4.0).floor() / 4.0
    };
    for case in g.data["nelder_mead"].as_array().unwrap() {
        let o = &case["options"];
        let options = Options {
            xatol: o["xatol"].as_f64().unwrap_or(1e-4),
            fatol: o["fatol"].as_f64().unwrap_or(1e-4),
            maxiter: o["maxiter"].as_u64().unwrap_or(0) as usize,
        };
        let x0 = floats(&case["x0"]);
        let (x, fun) = match case["name"].as_str().unwrap() {
            "clamped" => minimize(clamped, &x0, &options),
            _ => minimize(rosen, &x0, &options),
        };
        assert_close(&x, &floats(&case["x"]), 1e-9, case["name"].as_str().unwrap());
        assert!((fun - case["fun"].as_f64().unwrap()).abs() < 1e-9);
    }
}

#[test]
fn statistics_match_numpy() {
    let g = load();
    let s = &g.data["stats"];
    assert_eq!(stats::median(&g.x[..10]), s["median_even"].as_f64().unwrap());
    assert_eq!(stats::median(&g.x[..11]), s["median_odd"].as_f64().unwrap());
    assert!((stats::std(&g.x) - s["std"].as_f64().unwrap()).abs() < 1e-14);
    let t: Vec<f64> = (0..500).map(|i| i as f64 / g.fs).collect();
    let y: Vec<f64> = (0..500).map(|i| -60.0 * i as f64 / g.fs + g.x[i] * 0.01).collect();
    let (slope, intercept) = stats::polyfit1(&t, &y);
    assert_close(&[slope, intercept], &floats(&s["polyfit"]), 1e-10, "polyfit");
    assert_close(&stats::geomspace(20.0, 20000.0, 200), &floats(&s["geomspace"]), 1e-15, "geomspace");
    let xp = [0.0, 1.0, 2.0, 3.0];
    let fp = [1.0, 3.0, -2.0, 0.5];
    assert_eq!(stats::interp_all(&[0.5, 1.0, 2.5, -1.0, 9.0], &xp, &fp), floats(&s["interp"]));
}
