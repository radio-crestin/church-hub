//! The numbers of scripts/audio_analyzer.py: spectrum peaks, RMS over time, feedback, clipping, noise floor,
//! stereo phase and crest factor, with the same JSON keys (snake_case, as the Python wrote them).

use crate::dsp::fft::rfft;
use crate::dsp::peaks::{find_peaks, peak_widths, PeakOptions};
use crate::dsp::stats::{argmax, max, mean, median, min, sum};
use serde_json::{json, Value};

/// Samples per channel, -1..1, and the sample rate (soundfile.read).
pub struct Audio {
    pub channels: Vec<Vec<f64>>,
    pub sample_rate: u32,
}

impl Audio {
    pub fn frames(&self) -> usize {
        self.channels.first().map_or(0, Vec::len)
    }

    /// The analyses look at the first channel of a multichannel file.
    pub fn first(&self) -> &[f64] {
        &self.channels[0]
    }

    pub fn is_multichannel(&self) -> bool {
        self.channels.len() > 1
    }
}

const FRAME: usize = 4096;
const HOP: usize = 2048;

fn db(x: f64) -> f64 {
    20.0 * (x + 1e-10).log10()
}

/// np.hanning(n): the symmetric Hann window.
pub fn hanning(n: usize) -> Vec<f64> {
    if n == 1 {
        return vec![1.0];
    }
    (0..n).map(|i| 0.5 - 0.5 * (2.0 * std::f64::consts::PI * i as f64 / (n - 1) as f64).cos()).collect()
}

/// The windowed spectrum of the first `n` samples in dB, with its frequencies (bins 0..n/2).
pub fn spectrum_db(y: &[f64], sample_rate: u32, n: usize) -> (Vec<f64>, Vec<f64>) {
    let windowed: Vec<f64> = y[..n].iter().zip(hanning(n)).map(|(s, w)| s * w).collect();
    let bins = rfft(&windowed, n);
    let half = n / 2;
    let mag_db = bins[..half].iter().map(|c| db(2.0 / n as f64 * c.norm())).collect();
    let freqs = (0..half).map(|k| k as f64 * sample_rate as f64 / n as f64).collect();
    (freqs, mag_db)
}

/// RMS of each 4096-sample frame, hop 2048, in dB.
pub fn frame_rms_db(y: &[f64]) -> Vec<f64> {
    let frames = (y.len() as i64 - FRAME as i64).div_euclid(HOP as i64) + 1;
    // A file shorter than one frame (the Python fails on it): one frame of what there is.
    if frames < 1 {
        return vec![db((sum(&y.iter().map(|v| v * v).collect::<Vec<_>>()) / y.len().max(1) as f64).sqrt())];
    }
    (0..frames as usize)
        .map(|i| {
            let frame = &y[i * HOP..(i * HOP + FRAME).min(y.len())];
            db(mean(&frame.iter().map(|v| v * v).collect::<Vec<_>>()).sqrt())
        })
        .collect()
}

pub fn analyze_fft(audio: &Audio) -> Value {
    let y = audio.first();
    let n = y.len().min(8192 * 4);
    let (freqs, mag_db) = spectrum_db(y, audio.sample_rate, n);
    let peaks = find_peaks(&mag_db, &PeakOptions { height: Some(-40.0), prominence: Some(10.0), distance: Some(5.0) });
    let mut dominant: Vec<(f64, f64)> = peaks.indices.iter().map(|&p| (freqs[p], mag_db[p])).collect();
    dominant.sort_by(|a, b| b.1.total_cmp(&a.1)); // stable, like sorted(..., reverse=True)
    dominant.truncate(20);
    let top = argmax(&mag_db);
    json!({
        "sample_rate": audio.sample_rate,
        "fft_size": n,
        "dominant_frequencies": dominant.iter().map(|(f, a)| json!({"freq_hz": f, "amplitude_db": a})).collect::<Vec<_>>(),
        "max_frequency_hz": freqs[top],
        "max_amplitude_db": mag_db[top],
    })
}

pub fn analyze_rms(audio: &Audio) -> Value {
    let rms_db = frame_rms_db(audio.first());
    let audible: Vec<f64> = rms_db.iter().copied().filter(|v| *v > -100.0).collect();
    json!({
        "mean_rms_db": mean(&rms_db),
        "max_rms_db": max(&rms_db),
        "min_rms_db": if audible.is_empty() { -100.0 } else { min(&audible) },
        "dynamic_range_db": if audible.is_empty() { 0.0 } else { max(&rms_db) - min(&audible) },
        "duration_seconds": audio.frames() as f64 / audio.sample_rate as f64,
        "frame_count": rms_db.len(),
    })
}

/// Sustained narrow spectral peaks. The "Q" is the peak's bin index over its width, as the Python has it.
pub fn detect_feedback(audio: &Audio) -> Value {
    let y = audio.first();
    let n = y.len().min(65536);
    let (freqs, mag_db) = spectrum_db(y, audio.sample_rate, n);
    let found = find_peaks(&mag_db, &PeakOptions { height: Some(-20.0), prominence: Some(15.0), distance: None });
    let widths = peak_widths(&mag_db, &found.indices, 0.5).widths;
    let mut feedback = Vec::new();
    for (&peak, &width) in found.indices.iter().zip(&widths) {
        let freq = freqs[peak];
        if !(1.0..=30.0).contains(&width) || !(20.0..=16000.0).contains(&freq) {
            continue;
        }
        let q = peak as f64 / width.max(1.0);
        if q > 30.0 {
            feedback.push((freq, mag_db[peak], q, width * audio.sample_rate as f64 / n as f64));
        }
    }
    let recommendation: Vec<String> =
        feedback.iter().take(5).map(|(f, _, q, _)| format!("Notch EQ at {f:.0} Hz, Q={:.1}, -6 dB", q.min(10.0))).collect();
    let mut by_level = feedback.clone();
    by_level.sort_by(|a, b| b.1.total_cmp(&a.1));
    json!({
        "feedback_detected": !feedback.is_empty(),
        "feedback_frequencies": by_level.iter().map(|(f, a, q, bw)| json!({
            "frequency_hz": f, "amplitude_db": a, "q_factor": q, "bandwidth_hz": bw,
        })).collect::<Vec<_>>(),
        "recommendation": recommendation,
    })
}

pub fn detect_clipping(audio: &Audio) -> Value {
    if audio.is_multichannel() {
        let channels = audio.channels.iter().enumerate().map(|(ch, y)| (format!("channel_{ch}"), clipping_of(y, audio.sample_rate)));
        return Value::Object(channels.collect());
    }
    clipping_of(audio.first(), audio.sample_rate)
}

fn clipping_of(y: &[f64], sample_rate: u32) -> Value {
    let clipped: Vec<bool> = y.iter().map(|v| v.abs() >= 0.98).collect();
    let total = clipped.iter().filter(|c| **c).count();
    let rate = sample_rate as f64;
    // A run still clipping at the end of the file is not closed, so not listed (as in the Python).
    let mut regions = Vec::new();
    let (mut start, mut count, mut in_clip) = (0, 0, false);
    for (i, &c) in clipped.iter().enumerate() {
        if c {
            if !in_clip {
                start = i;
                in_clip = true;
            }
            count += 1;
        } else {
            if in_clip && count >= 3 {
                regions.push(json!({
                    "time_start": start as f64 / rate,
                    "time_end": i as f64 / rate,
                    "duration_ms": (i - start) as f64 / rate * 1000.0,
                }));
            }
            in_clip = false;
            count = 0;
        }
    }
    regions.truncate(50);
    let fraction = total as f64 / y.len() as f64;
    let severity = match total {
        0 => "none",
        _ if fraction < 0.001 => "minor",
        _ if fraction < 0.01 => "moderate",
        _ => "severe",
    };
    json!({
        "clipped_samples": total,
        "clipped_percentage": fraction * 100.0,
        "clip_regions": regions,
        "is_clipping": total > 0,
        "severity": severity,
    })
}

pub fn measure_noise_floor(audio: &Audio) -> Value {
    let mut rms_db = frame_rms_db(audio.first());
    rms_db.sort_by(f64::total_cmp);
    let quiet = (rms_db.len() / 10).max(1);
    let noise_floor = median(&rms_db[..quiet]);
    let signal_peak = max(&rms_db);
    let quality = match noise_floor {
        f if f < -60.0 => "excellent",
        f if f < -45.0 => "good",
        f if f < -30.0 => "fair",
        _ => "poor",
    };
    json!({
        "noise_floor_db": noise_floor,
        "signal_peak_db": signal_peak,
        "snr_db": signal_peak - noise_floor,
        "quality": quality,
    })
}

/// np.corrcoef(a, b)[0, 1]: NaN when either is constant.
pub fn correlation(a: &[f64], b: &[f64]) -> f64 {
    let (ma, mb) = (mean(a), mean(b));
    let da: Vec<f64> = a.iter().map(|v| v - ma).collect();
    let db: Vec<f64> = b.iter().map(|v| v - mb).collect();
    let cov = sum(&da.iter().zip(&db).map(|(x, y)| x * y).collect::<Vec<_>>());
    let va = sum(&da.iter().map(|x| x * x).collect::<Vec<_>>());
    let vb = sum(&db.iter().map(|y| y * y).collect::<Vec<_>>());
    (cov / (va * vb).sqrt()).clamp(-1.0, 1.0)
}

pub fn measure_phase_correlation(audio: &Audio) -> Value {
    if audio.channels.len() < 2 {
        return json!({"error": "Requires stereo signal (2+ channels)"});
    }
    let (left, right) = (&audio.channels[0], &audio.channels[1]);
    let overall = correlation(left, right);
    let mut frames: Vec<f64> = (0..left.len().saturating_sub(FRAME))
        .step_by(HOP)
        .map(|i| correlation(&left[i..i + FRAME], &right[i..i + FRAME]))
        .filter(|c| !c.is_nan())
        .collect();
    if frames.is_empty() {
        frames.push(0.0);
    }
    let assessment = match overall {
        c if c > 0.5 => "mono-compatible",
        c if c > 0.0 => "wide stereo",
        c if c > -0.3 => "phase issues",
        _ => "severe phase cancellation",
    };
    json!({
        "overall_correlation": overall,
        "min_correlation": min(&frames),
        "max_correlation": max(&frames),
        "mean_correlation": mean(&frames),
        "phase_issues": frames.iter().any(|c| *c < -0.3),
        "anti_phase_percentage": frames.iter().filter(|c| **c < 0.0).count() as f64 / frames.len() as f64 * 100.0,
        "assessment": assessment,
    })
}

pub fn measure_crest_factor(audio: &Audio) -> Value {
    let y = audio.first();
    let peak = y.iter().fold(0.0f64, |m, v| m.max(v.abs()));
    let rms = mean(&y.iter().map(|v| v * v).collect::<Vec<_>>()).sqrt();
    if rms < 1e-10 {
        return json!({"error": "Signal too quiet"});
    }
    let crest = peak / rms;
    let crest_db = 20.0 * crest.log10();
    let interpretation = match crest_db {
        c if c < 6.0 => "over-compressed",
        c if c < 10.0 => "heavily compressed",
        c if c < 18.0 => "normal",
        _ => "very dynamic",
    };
    json!({
        "crest_factor": crest,
        "crest_factor_db": crest_db,
        "peak_dbfs": db(peak),
        "rms_dbfs": db(rms),
        "interpretation": interpretation,
    })
}

pub fn full_analysis(audio: &Audio) -> Value {
    let mut result = json!({
        "file_info": {
            "sample_rate": audio.sample_rate,
            "channels": audio.channels.len(),
            "duration_seconds": audio.frames() as f64 / audio.sample_rate as f64,
            "total_samples": audio.frames(),
        },
        "rms": analyze_rms(audio),
        "fft": analyze_fft(audio),
        "noise_floor": measure_noise_floor(audio),
        "clipping": detect_clipping(audio),
        "crest_factor": measure_crest_factor(audio),
        "feedback": detect_feedback(audio),
    });
    if audio.channels.len() >= 2 {
        result["phase_correlation"] = measure_phase_correlation(audio);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hanning_matches_numpy() {
        let w = hanning(5);
        assert!(w.iter().zip([0.0, 0.5, 1.0, 0.5, 0.0]).all(|(a, b)| (a - b).abs() < 1e-12), "{w:?}");
    }

    #[test]
    fn correlation_of_opposites_and_constants() {
        assert!((correlation(&[1.0, 2.0, 3.0], &[3.0, 2.0, 1.0]) + 1.0).abs() < 1e-12);
        assert!(correlation(&[1.0, 1.0], &[1.0, 2.0]).is_nan());
    }

    #[test]
    fn a_clip_run_needs_three_samples_and_an_end() {
        let mut y = vec![0.0; 100];
        y[10..15].fill(1.0);
        y[20..22].fill(-1.0);
        y[97..].fill(1.0);
        let result = clipping_of(&y, 100);
        assert_eq!(result["clipped_samples"], 10);
        assert_eq!(result["clip_regions"].as_array().unwrap().len(), 1);
        assert_eq!(result["clip_regions"][0]["duration_ms"], 50.0);
        assert_eq!(result["severity"], "severe");
    }
}
