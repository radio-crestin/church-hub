//! The speech-to-pause ratio and the tone of a stretch of the mix (mono), measured as the reference recordings of
//! the console's stream were.

use super::report::Speech;
use church_hub_hostfx::dsp::{Svf, SvfMode};

/// 50 ms frames of the mono mix: speech = median of the frames above the 60th percentile, pauses = below the 20th.
pub fn speech_ratio(mono: &[f32], rate: f32) -> Speech {
    let frame = (rate / 20.0) as usize;
    let levels = |x: &[f32]| -> Vec<f64> {
        x.chunks_exact(frame)
            .map(|f| {
                let power = f.iter().map(|s| f64::from(*s).powi(2)).sum::<f64>() / frame as f64;
                10.0 * (power + 1e-15).log10()
            })
            .collect()
    };
    let db = levels(mono);
    let mut first = Svf::new(SvfMode::HighPass, 5000.0, 0.541, 0.0, rate);
    let mut second = Svf::new(SvfMode::HighPass, 5000.0, 1.307, 0.0, rate);
    let high: Vec<f32> = mono
        .iter()
        .map(|s| second.process(first.process(*s)))
        .collect();
    let high_db = levels(&high);
    let (p60, p20) = (percentile(&db, 0.6), percentile(&db, 0.2));
    let speech: Vec<f64> = db.iter().copied().filter(|v| *v > p60).collect();
    let pauses: Vec<usize> = (0..db.len()).filter(|&i| db[i] < p20).collect();
    let (s, p) = (
        median(&speech),
        median(&pauses.iter().map(|&i| db[i]).collect::<Vec<_>>()),
    );
    Speech {
        speech_db: s,
        pauses_db: p,
        ratio_db: s - p,
        pauses_above_5k_db: median(&pauses.iter().map(|&i| high_db[i]).collect::<Vec<_>>()),
    }
}

/// Mean spectral density per octave-ish band, relative to 500 Hz-1 kHz: 4th-order band-passes, each band's power
/// divided by its width.
pub fn tone(mono: &[f32], rate: f32) -> Vec<(String, f64)> {
    const BANDS: [(f32, f32); 8] = [
        (40.0, 100.0),
        (100.0, 250.0),
        (250.0, 500.0),
        (500.0, 1000.0),
        (1000.0, 2000.0),
        (2000.0, 4000.0),
        (4000.0, 8000.0),
        (8000.0, 16000.0),
    ];
    let density: Vec<f64> = BANDS
        .iter()
        .map(|&(low, high)| {
            let mut f = [
                Svf::new(SvfMode::HighPass, low, 0.541, 0.0, rate),
                Svf::new(SvfMode::HighPass, low, 1.307, 0.0, rate),
                Svf::new(SvfMode::LowPass, high, 0.541, 0.0, rate),
                Svf::new(SvfMode::LowPass, high, 1.307, 0.0, rate),
            ];
            let power = mono
                .iter()
                .map(|&x| f64::from(f.iter_mut().fold(x, |y, s| s.process(y))).powi(2))
                .sum::<f64>()
                / mono.len().max(1) as f64;
            power / f64::from(high - low)
        })
        .collect();
    let reference = density[3].max(1e-30);
    BANDS
        .iter()
        .zip(&density)
        .map(|(&(low, high), d)| {
            (
                format!("{low}-{high}"),
                10.0 * (d.max(1e-30) / reference).log10(),
            )
        })
        .collect()
}

/// Linear interpolation between the closest ranks (numpy's default).
fn percentile(values: &[f64], p: f64) -> f64 {
    let mut v = values.to_vec();
    v.sort_by(f64::total_cmp);
    if v.is_empty() {
        return f64::NEG_INFINITY;
    }
    let x = (v.len() - 1) as f64 * p;
    let (i, t) = (x.floor() as usize, x - x.floor());
    v[i] + (v[(i + 1).min(v.len() - 1)] - v[i]) * t
}

fn median(values: &[f64]) -> f64 {
    percentile(values, 0.5)
}
