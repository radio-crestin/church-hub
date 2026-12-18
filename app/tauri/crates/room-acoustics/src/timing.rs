//! Arrival time and polarity from an impulse response (timing.py).

use crate::dsp::fft::{rfft, rfftfreq};
use crate::dsp::filter::{butter, sosfiltfilt, Band};
use crate::dsp::{envelope, stats};
use crate::util::round;

/// The band a speaker's phase is flattest in, where the sign of the direct sound means something.
pub const POLARITY_BAND_HZ: (f64, f64) = (500.0, 4000.0);
/// A sub has nothing in that band: it keeps the band its own arrival is read in.
pub const SUB_BAND_HZ: (f64, f64) = (30.0, 200.0);
/// The direct sound stands this far above what surrounds it when its sign is beyond doubt.
pub const CLARITY_FULL_DB: f64 = 10.0;

/// A polarity verdict: which sign the direct sound reads as, and how far that reading can be trusted
/// (0 = the sign is whatever the room made of it, 1 = unmistakable).
#[derive(Debug, Clone, PartialEq)]
pub struct Polarity {
    pub sign: &'static str,
    pub confidence: f64,
}

impl Polarity {
    pub fn to_json(&self) -> serde_json::Value {
        serde_json::json!({"sign": self.sign, "confidence": round(self.confidence, 2)})
    }

    pub fn flipped(&self) -> Self {
        Self { sign: if self.sign == "normal" { "inverted" } else { "normal" }, confidence: self.confidence }
    }
}

/// The direct sound of an IR: {peakMs, onsetMs, polarity, peakIndex, lowFrequency} in the Python.
#[derive(Debug, Clone, PartialEq)]
pub struct Arrival {
    pub peak_ms: f64,
    pub onset_ms: f64,
    pub polarity: Polarity,
    pub peak_index: usize,
    pub low_frequency: bool,
}

impl Arrival {
    pub fn to_json(&self) -> serde_json::Value {
        serde_json::json!({"peakMs": self.peak_ms, "onsetMs": self.onset_ms, "polarity": self.polarity.to_json(),
                           "peakIndex": self.peak_index, "lowFrequency": self.low_frequency})
    }
}

/// Fractional index of the extremum around sample i (parabolic interpolation).
pub fn parabolic_peak(y: &[f64], i: usize) -> f64 {
    if 0 < i && i + 1 < y.len() {
        let (a, b, c) = (y[i - 1], y[i], y[i + 1]);
        let denom = a - 2.0 * b + c;
        if denom.abs() > 1e-20 {
            return i as f64 + 0.5 * (a - c) / denom;
        }
    }
    i as f64
}

/// True when almost all energy is below 300 Hz (a subwoofer-like IR).
pub fn is_low_frequency(ir: &[f64], fs: u32) -> bool {
    let spectrum: Vec<f64> = rfft(ir, ir.len()).iter().map(|c| c.norm().powi(2)).collect();
    let freqs = rfftfreq(ir.len(), 1.0 / fs as f64);
    let high: Vec<f64> = spectrum.iter().zip(&freqs).filter(|(_, &f)| f > 300.0).map(|(&p, _)| p).collect();
    stats::sum(&high) / stats::sum(&spectrum).max(1e-20) < 0.1
}

fn bandpass(ir: &[f64], fs: u32, band: (f64, f64)) -> Vec<f64> {
    sosfiltfilt(&butter(2, Band::Bandpass(band.0, band.1.min(0.45 * fs as f64)), fs as f64), ir)
}

/// Zero-phase 30-200 Hz band-pass for sub-like IRs: ringing above the passband and the pre-ringing a
/// 20 Hz sweep start leaves below it must not decide the arrival or polarity.
pub fn analysis_signal(ir: &[f64], fs: u32, low_frequency: bool) -> Vec<f64> {
    if !low_frequency {
        return ir.to_vec();
    }
    bandpass(ir, fs, SUB_BAND_HZ)
}

/// The signal the sign of the direct sound is read from: 500 Hz-4 kHz for a top, where its own phase
/// response is close to flat and a band-limited mic still follows it; a sub keeps its 30-200 Hz band.
/// Out of band the crossover's phase turn, not the wiring, decides which way the first lobe points.
pub fn polarity_signal(ir: &[f64], fs: u32, low_frequency: bool) -> Vec<f64> {
    bandpass(ir, fs, polarity_band(low_frequency))
}

/// The band a polarity is read in: a sub's own, or the flat-phase band of a top.
pub fn polarity_band(low_frequency: bool) -> (f64, f64) {
    if low_frequency {
        SUB_BAND_HZ
    } else {
        POLARITY_BAND_HZ
    }
}

/// How much wider the windows have to be for a band that much lower: a 30-200 Hz lobe is some eighteen
/// times longer than a 500 Hz-4 kHz one, so +/-1 ms around a sub's peak never leaves its own first lobe.
fn band_scale(band: (f64, f64)) -> f64 {
    (POLARITY_BAND_HZ.0 * POLARITY_BAND_HZ.1).sqrt() / (band.0 * band.1).sqrt()
}

/// The opposite-sign ringing the band-pass leaves around a clean impulse all on its own. A sign standing
/// that far clear of what surrounds it is as certain as this band can make it; without taking it out, a
/// perfect impulse would never score above about 0.64.
fn filter_ringing(fs: u32, band: (f64, f64)) -> f64 {
    let reach = samples(band_scale(band), fs);
    let mid = 10 * reach.max(1);
    let mut probe = vec![0.0; 2 * mid + 1];
    probe[mid] = 1.0;
    let h = bandpass(&probe, fs, band);
    // The band-pass is zero-phase, so the probe's own lobe stays at the middle.
    opposite_lobe(&h, mid, reach) / h[mid].abs().max(1e-20)
}

/// The largest lobe of the opposite sign within `reach` samples of the direct one.
fn opposite_lobe(h: &[f64], lobe_i: usize, reach: usize) -> f64 {
    let value = h[lobe_i];
    let start = lobe_i.saturating_sub(reach);
    let stop = (lobe_i + reach + 1).min(h.len());
    h[start..stop].iter().filter(|v| **v * value < 0.0).fold(0.0f64, |m, v| m.max(v.abs()))
}

/// Peak and onset time, polarity and peak index of the direct sound.
pub fn arrival(ir: &[f64], fs: u32, low_frequency: Option<bool>) -> Arrival {
    let low_frequency = low_frequency.unwrap_or_else(|| is_low_frequency(ir, fs));
    let rate = fs as f64;
    let h = analysis_signal(ir, fs, low_frequency);
    let magnitude: Vec<f64> = h.iter().map(|v| v.abs()).collect();
    let i = if low_frequency { direct_sound_index(&h, fs, 0.25, 0.004) } else { stats::argmax(&magnitude) };
    let peak_amp = magnitude[i];
    let peak_idx = parabolic_peak(&magnitude, i);

    let window_start = i.saturating_sub((0.010 * rate) as usize);
    let onset_idx = (window_start..=i).find(|&k| magnitude[k] >= 0.1 * peak_amp).unwrap_or(i);

    let p = polarity_signal(ir, fs, low_frequency);
    // A sub's arrival already is the strongest lobe of its direct sound; a top's first strong lobe can
    // come before the band-limited peak.
    let lobe = if low_frequency { i } else { direct_lobe_index(&p, band_peak_index(&p, i, fs), onset_idx) };
    let polarity = polarity_at(&p, lobe, onset_idx, fs, polarity_band(low_frequency));
    Arrival { peak_ms: 1000.0 * peak_idx / rate, onset_ms: 1000.0 * onset_idx as f64 / rate, polarity, peak_index: i, low_frequency }
}

/// Direct sound of a sub: the first envelope peak within 12 dB of the strongest one (a later room-mode
/// build-up can be louder than the direct sound), then the strongest lobe inside it.
pub fn direct_sound_index(h: &[f64], fs: u32, fraction: f64, lobe_s: f64) -> usize {
    let env = envelope(h);
    let threshold = fraction * stats::max(&env);
    let mut k = env.iter().position(|&v| v >= threshold).unwrap_or(0);
    while k + 1 < env.len() && env[k + 1] >= env[k] {
        k += 1;
    }
    let reach = (lobe_s * fs as f64) as usize;
    let start = k.saturating_sub(reach);
    let stop = (k + reach + 1).min(h.len());
    let lobe: Vec<f64> = h[start..stop].iter().map(|v| v.abs()).collect();
    start + stats::argmax(&lobe)
}

/// Index of the first strong lobe (>= 50% of the peak) of the direct sound, else the peak itself.
pub fn direct_lobe_index(h: &[f64], peak_i: usize, onset_i: usize) -> usize {
    let threshold = 0.5 * h[peak_i].abs();
    let start = onset_i.saturating_sub(2);
    let segment = &h[start..=peak_i];
    for k in 1..segment.len().saturating_sub(1) {
        let v = segment[k];
        let is_extremum = v.abs() >= segment[k - 1].abs() && v.abs() >= segment[k + 1].abs();
        if is_extremum && v.abs() >= threshold {
            return start + k;
        }
    }
    peak_i
}

/// Samples in `ms` milliseconds.
fn samples(ms: f64, fs: u32) -> usize {
    (ms * fs as f64 / 1000.0).round() as usize
}

/// Mean square of h[a..b], 0 outside the signal.
fn power(h: &[f64], a: usize, b: usize) -> f64 {
    let (a, b) = (a.min(h.len()), b.min(h.len()));
    if b <= a {
        return 0.0;
    }
    stats::mean(&h[a..b].iter().map(|v| v * v).collect::<Vec<_>>())
}

/// How far the direct sound stands above what sits around it (dB): its first millisecond against the
/// few milliseconds of early reflections after it and the quiet before it. The band-pass rings either
/// side of the onset, so the "before" window starts 6 ms back and stops 3 ms before it.
pub fn direct_clarity_db(h: &[f64], onset_i: usize, fs: u32, band: (f64, f64)) -> f64 {
    let scale = band_scale(band);
    let direct_end = onset_i + samples(scale, fs);
    let direct = power(h, onset_i, direct_end);
    let before = power(h, onset_i.saturating_sub(samples(6.0 * scale, fs)), onset_i.saturating_sub(samples(3.0 * scale, fs)));
    let after = power(h, direct_end, onset_i + samples(5.0 * scale, fs));
    10.0 * (direct / before.max(after).max(1e-30)).log10()
}

/// The sign of the direct sound and how far that sign can be trusted (0-1): the direct lobe against the
/// largest opposite-sign lobe within +/-1 ms, scaled by how clearly the direct sound stands out at all.
/// In a reverberant room an early reflection of the opposite sign drives this towards 0.
pub fn polarity_at(h: &[f64], lobe_i: usize, onset_i: usize, fs: u32, band: (f64, f64)) -> Polarity {
    let value = h[lobe_i];
    let sign = if value > 0.0 { "normal" } else { "inverted" };
    let reach = samples(band_scale(band), fs);
    let ringing = filter_ringing(fs, band);
    let against = opposite_lobe(h, lobe_i, reach) / value.abs().max(1e-20);
    // Ringing of the band-pass itself still counts as certain; an opposite lobe as big as the direct one
    // means the room, not the wiring, decided the sign.
    let margin = ((1.0 - against) / (1.0 - ringing).max(1e-6)).clamp(0.0, 1.0);
    let clarity = (direct_clarity_db(h, onset_i, fs, band) / CLARITY_FULL_DB).clamp(0.0, 1.0);
    Polarity { sign, confidence: margin * clarity }
}

/// How two speakers' direct sounds compare at the same mic position, over the band their phase is
/// flattest in: +1 the same polarity, -1 opposite, and how far from 0 is how clearly.
/// Each IR is lined up on its own direct sound first, so different distances don't matter.
pub fn relative_polarity(a: &[f64], a_peak: usize, b: &[f64], b_peak: usize, fs: u32) -> f64 {
    let (ha, hb) = (polarity_signal(a, fs, false), polarity_signal(b, fs, false));
    let (ia, ib) = (band_peak_index(&ha, a_peak, fs), band_peak_index(&hb, b_peak, fs));
    let reach = samples(0.6, fs);
    let span = reach.min(ia).min(ib);
    let tail = reach.min(ha.len() - 1 - ia).min(hb.len() - 1 - ib);
    let (xa, xb) = (&ha[ia - span..=ia + tail], &hb[ib - span..=ib + tail]);
    let dot: f64 = xa.iter().zip(xb).map(|(x, y)| x * y).sum();
    let norm = (xa.iter().map(|x| x * x).sum::<f64>() * xb.iter().map(|y| y * y).sum::<f64>()).sqrt();
    if norm <= 1e-30 {
        0.0
    } else {
        (dot / norm).clamp(-1.0, 1.0)
    }
}

/// The band-limited signal's own strongest lobe within +/-1 ms of the broadband peak.
fn band_peak_index(h: &[f64], peak_i: usize, fs: u32) -> usize {
    let reach = samples(1.0, fs);
    let start = peak_i.saturating_sub(reach).min(h.len() - 1);
    let stop = (peak_i + reach + 1).min(h.len());
    start + stats::argmax(&h[start..stop].iter().map(|v| v.abs()).collect::<Vec<_>>())
}
