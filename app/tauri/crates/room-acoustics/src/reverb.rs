//! Reverberation time per octave band (Schroeder backward integration, T20/T30/EDT) (reverb.py).
//! The model-based estimate (predicted_rt60) lives with the room model in predicted_rt60.rs.

use crate::dsp::filter::{butter, sosfiltfilt, sosfiltfilt_padlen, Band};
use crate::dsp::stats;
use crate::filters::{octave_band_sos, OCTAVE_BANDS};
use crate::util::power_to_db;
use serde_json::{json, Value};

/// {edt, t20, t30, rt60} in seconds, None where the decay could not be measured.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct DecayMetrics {
    pub edt: Option<f64>,
    pub t20: Option<f64>,
    pub t30: Option<f64>,
    pub rt60: Option<f64>,
}

pub const METRIC_NAMES: [&str; 4] = ["edt", "t20", "t30", "rt60"];

impl DecayMetrics {
    pub fn get(&self, name: &str) -> Option<f64> {
        match name {
            "edt" => self.edt,
            "t20" => self.t20,
            "t30" => self.t30,
            _ => self.rt60,
        }
    }

    fn from_fn(mut f: impl FnMut(&str) -> Option<f64>) -> Self {
        Self { edt: f("edt"), t20: f("t20"), t30: f("t30"), rt60: f("rt60") }
    }

    pub fn to_json(&self) -> Value {
        json!({"edt": self.edt, "t20": self.t20, "t30": self.t30, "rt60": self.rt60})
    }
}

/// Decay metrics per octave band (in OCTAVE_BANDS order, as strings like the Python's keys) and broadband.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct BandRt60 {
    pub bands: Vec<(String, DecayMetrics)>,
    pub broadband: DecayMetrics,
}

impl BandRt60 {
    pub fn to_json(&self) -> Value {
        let bands: serde_json::Map<String, Value> = self.bands.iter().map(|(b, m)| (b.clone(), m.to_json())).collect();
        json!({"bands": bands, "broadband": self.broadband.to_json()})
    }

    pub fn band(&self, name: &str) -> Option<&DecayMetrics> {
        self.bands.iter().find(|(b, _)| b == name).map(|(_, m)| m)
    }
}

/// The samples of the 10 ms blocks the decay is judged in.
fn block_len(fs: u32) -> usize {
    ((0.010 * fs as f64) as usize).max(1)
}

/// Mean energy of each whole 10 ms block: the envelope the truncation and the peak-to-noise both read.
pub fn block_envelope(energy: &[f64], fs: u32) -> Vec<f64> {
    let block = block_len(fs);
    energy[..energy.len() / block * block].chunks(block).map(stats::mean).collect()
}

/// An IR's noise floor: the mean energy of its last 10%. The RT60's truncation and the capture's peak-to-noise
/// (`peak_to_noise_db`) both stand on this one number, so they can't disagree about where the noise starts.
pub fn noise_floor(energy: &[f64]) -> f64 {
    stats::mean(&energy[energy.len() - (energy.len() / 10).max(1)..])
}

/// Where the 10 ms-block envelope first falls to the noise floor + 5 dB (after its maximum).
pub fn truncation_index(energy: &[f64], fs: u32, noise_power: f64) -> usize {
    let block = block_len(fs);
    let env = block_envelope(energy, fs);
    if env.is_empty() {
        return energy.len();
    }
    let floor_db = power_to_db(noise_power) + 5.0;
    let start = stats::argmax(&env);
    match env[start..].iter().position(|&e| power_to_db(e) < floor_db) {
        Some(below) => (start + below) * block,
        None => energy.len(),
    }
}

/// Energy decay curve in dB (0 at the start), with noise compensation and truncation.
pub fn schroeder_db(h: &[f64], fs: u32) -> Option<Vec<f64>> {
    let energy: Vec<f64> = h.iter().map(|v| v * v).collect();
    let noise = noise_floor(&energy);
    let end = truncation_index(&energy, fs, noise);
    if end < (0.020 * fs as f64) as usize {
        return None;
    }
    let useful: Vec<f64> = energy[..end].iter().map(|e| (e - noise).max(0.0)).collect();
    let reversed: Vec<f64> = useful.iter().rev().copied().collect();
    let mut edc = stats::cumsum(&reversed);
    edc.reverse();
    if edc[0] <= 0.0 {
        return None;
    }
    let total = edc[0];
    Some(edc.iter().map(|e| power_to_db(e / total)).collect())
}

/// Time for a linear fit between top_db and bottom_db, extrapolated to -60 dB.
pub fn decay_time(edc_db: &[f64], fs: u32, top_db: f64, bottom_db: f64) -> Option<f64> {
    let idx: Vec<usize> = (0..edc_db.len()).filter(|&i| edc_db[i] <= top_db && edc_db[i] >= bottom_db).collect();
    if idx.len() < 10.max((0.005 * fs as f64) as usize) || stats::min(edc_db) > bottom_db {
        return None;
    }
    let t: Vec<f64> = idx.iter().map(|&i| i as f64 / fs as f64).collect();
    let y: Vec<f64> = idx.iter().map(|&i| edc_db[i]).collect();
    let (slope, _) = stats::polyfit1(&t, &y);
    if slope >= 0.0 {
        return None;
    }
    Some(-60.0 / slope)
}

/// {edt, t20, t30, rt60} for one (band-filtered) IR starting at the direct sound.
pub fn decay_metrics(h: &[f64], fs: u32) -> DecayMetrics {
    let Some(edc) = schroeder_db(h, fs) else { return DecayMetrics::default() };
    let t20 = decay_time(&edc, fs, -5.0, -25.0);
    let t30 = decay_time(&edc, fs, -5.0, -35.0);
    let edt = decay_time(&edc, fs, 0.0, -10.0);
    DecayMetrics { edt, t20, t30, rt60: t30.or(t20) }
}

/// RT60 per octave band plus broadband, from the direct sound onward.
pub fn band_rt60(ir: &[f64], fs: u32, start_index: usize) -> BandRt60 {
    let h = &ir[start_index.saturating_sub((0.001 * fs as f64) as usize)..];
    let mut bands = vec![];
    for fc in OCTAVE_BANDS {
        if fc as f64 * 1.41 >= 0.45 * fs as f64 {
            continue;
        }
        let filtered = sosfiltfilt(&octave_band_sos(fc as f64, fs as f64), h);
        bands.push((fc.to_string(), decay_metrics(&filtered, fs)));
    }
    BandRt60 { bands, broadband: decay_metrics(h, fs) }
}

/// How far an IR stands above its noise floor (dB), broadband and per octave band in OCTAVE_BANDS order.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct IrSnr {
    pub broadband: Option<f64>,
    pub bands: Vec<(String, f64)>,
    /// Bands the speaker hardly plays (its loudest 10 ms there more than UNPLAYED_DB under its loudest band's): a
    /// sub above its low-pass, a top without its sub. Their figure says nothing about the noise, so nothing is
    /// judged by it.
    pub unplayed: Vec<String>,
}

/// How far under the loudest band a band's direct sound is when the speaker doesn't play there.
pub const UNPLAYED_DB: f64 = 30.0;

impl IrSnr {
    /// `{broadband, bands: {"63": dB, ...}}`, as capture.json carries it (`irSnrDb`).
    pub fn to_json(&self) -> Value {
        let bands: serde_json::Map<String, Value> = self.bands.iter().map(|(b, db)| (b.clone(), crate::util::rounded(*db, 1))).collect();
        json!({"broadband": self.broadband.map(|db| crate::util::rounded(db, 1)), "bands": bands, "unplayed": self.unplayed})
    }

    /// From capture.json's (or a manifest capture's) `irSnrDb`; None when it has none.
    pub fn from_json(value: Option<&Value>) -> Option<Self> {
        let value = value.filter(|v| v.is_object())?;
        let bands = value["bands"].as_object().into_iter().flatten().filter_map(|(b, db)| Some((b.clone(), db.as_f64()?))).collect();
        let unplayed = value["unplayed"].as_array().into_iter().flatten().filter_map(|b| b.as_str().map(String::from)).collect();
        Some(Self { broadband: value["broadband"].as_f64(), bands, unplayed })
    }

    pub fn band(&self, name: &str) -> Option<f64> {
        self.bands.iter().find(|(b, _)| b == name).map(|(_, db)| *db)
    }

    /// The bands the speaker plays, with their figures.
    pub fn played(&self) -> impl Iterator<Item = &(String, f64)> {
        self.bands.iter().filter(|(b, _)| !self.unplayed.contains(b))
    }
}

/// The peak-to-noise of an IR from its direct sound on (`h`, sliced as band_rt60 does), in dB: its loudest 10 ms
/// block over its noise floor, the decay range the RT60 has to work in. The floor is the late tail's (`noise_floor`,
/// the one the RT60 truncates at) or `pre_floor`, the energy ahead of the direct sound, when that is louder:
/// distortion products or pre-ringing there are as much in the way as noise.
pub fn peak_to_noise_db(h: &[f64], pre_floor: Option<f64>, fs: u32) -> Option<f64> {
    let energy: Vec<f64> = h.iter().map(|v| v * v).collect();
    let peak = block_envelope(&energy, fs).into_iter().fold(0.0, f64::max);
    if peak <= 0.0 {
        return None;
    }
    let floor = noise_floor(&energy).max(pre_floor.unwrap_or(0.0)).max(1e-30);
    Some(10.0 * (peak / floor).log10())
}

/// The IR's peak-to-noise broadband and in each octave band whose centre the sweep covered (`f1`..`f2`), read from
/// the direct sound on as band_rt60 reads its decays (`peak_index` and `onset_index` are arrival()'s). Broadband is
/// across the bands the speaker plays (63 Hz-8 kHz octaves for a full-range box, 63-250 Hz for a sub): the noise above
/// and below them is no part of anything the capture is used for, and would put every band-limited speaker in doubt.
///
/// A band also checks the region before the direct sound, from 1 ms in (the deconvolution's edge) to 12 of its
/// periods (2 ms at least) ahead of the onset, where its filter's own ringing from the direct sound has died down;
/// only when that leaves two periods (5 ms at least) to read. The broadband figure doesn't: unfiltered, the few ms
/// before the peak hold what rings ahead of any direct sound (the converters' linear-phase filters, the sweep's band
/// edges), 3-29 dB over the tail's floor on the XR18 captures of 2026-10-23, where the bands read within a few dB of
/// their tails.
pub fn ir_snr(ir: &[f64], fs: u32, peak_index: usize, onset_index: usize, f1: f64, f2: f64) -> IrSnr {
    let samples = |seconds: f64| (seconds * fs as f64) as usize;
    let h = &ir[peak_index.saturating_sub(samples(0.001)).min(ir.len())..];
    let mut bands = vec![];
    let mut peaks = vec![];
    for fc in OCTAVE_BANDS {
        let centre = fc as f64;
        if centre * 1.41 >= 0.45 * fs as f64 || centre < f1 || centre > f2 {
            continue;
        }
        let sos = octave_band_sos(centre, fs as f64);
        if h.len() <= sosfiltfilt_padlen(&sos) {
            continue;
        }
        let (start, end) = (samples(0.001), onset_index.saturating_sub(samples((12.0 / centre).max(0.002))));
        let pre_floor = (end >= start + samples((2.0 / centre).max(0.005)) && end <= ir.len()).then(|| {
            let whole = sosfiltfilt(&sos, ir);
            stats::mean(&whole[start..end].iter().map(|v| v * v).collect::<Vec<_>>())
        });
        let filtered = sosfiltfilt(&sos, h);
        if let Some(db) = peak_to_noise_db(&filtered, pre_floor, fs) {
            bands.push((fc.to_string(), db));
            peaks.push(block_envelope(&filtered.iter().map(|v| v * v).collect::<Vec<_>>(), fs).into_iter().fold(0.0, f64::max));
        }
    }
    let loudest = peaks.iter().copied().fold(0.0, f64::max);
    let unplayed: Vec<String> =
        bands.iter().zip(&peaks).filter(|(_, p)| 10.0 * (loudest / p.max(1e-300)).log10() > UNPLAYED_DB).map(|((b, _), _)| b.clone()).collect();
    let played: Vec<f64> = bands.iter().filter(|(b, _)| !unplayed.contains(b)).filter_map(|(b, _)| b.parse().ok()).collect();
    let span = match (played.first(), played.last()) {
        (Some(lo), Some(hi)) => Some(butter(3, Band::Bandpass(lo / 2f64.sqrt(), (hi * 2f64.sqrt()).min(0.45 * fs as f64)), fs as f64)),
        _ => None,
    };
    let broadband = match span.filter(|sos| h.len() > sosfiltfilt_padlen(sos)) {
        Some(sos) => peak_to_noise_db(&sosfiltfilt(&sos, h), None, fs),
        None => peak_to_noise_db(h, None, fs),
    };
    IrSnr { broadband, bands, unplayed }
}

fn median_of(values: impl Iterator<Item = Option<f64>>) -> Option<f64> {
    let present: Vec<f64> = values.flatten().collect();
    if present.is_empty() { None } else { Some(stats::median(&present)) }
}

/// Median across captures of each band's metrics.
pub fn combine(results: &[BandRt60]) -> BandRt60 {
    let Some(first) = results.first() else { return BandRt60::default() };
    let bands = first
        .bands
        .iter()
        .map(|(band, _)| {
            let metrics = DecayMetrics::from_fn(|k| median_of(results.iter().filter_map(|r| r.band(band)).map(|m| m.get(k))));
            (band.clone(), metrics)
        })
        .collect();
    let broadband = DecayMetrics::from_fn(|k| median_of(results.iter().map(|r| r.broadband.get(k))));
    BandRt60 { bands, broadband }
}

pub fn mid_rt60(combined: &BandRt60) -> Option<f64> {
    let values: Vec<f64> = ["500", "1000"].iter().filter_map(|b| combined.band(b).and_then(|m| m.rt60)).collect();
    if !values.is_empty() {
        return Some(stats::mean(&values));
    }
    combined.broadband.rt60
}

/// Guidance for rooms with amplified sound (DIN 18041 'speech/presentation': 0.37 lg V - 0.14).
pub fn target_rt60(volume_m3: Option<f64>) -> Option<f64> {
    let volume = volume_m3.filter(|&v| v != 0.0)?;
    Some(f64::max(0.2, 0.37 * volume.log10() - 0.14))
}

fn problem(severity: &str, kind: &str, message: String) -> Value {
    json!({"severity": severity, "kind": kind, "message": message})
}

/// Problems about the room's decay: too live/dead, boomy bass. Returns them and the target mid RT60.
pub fn assess(combined: &BandRt60, volume_m3: Option<f64>) -> (Vec<Value>, Option<f64>) {
    let mut problems = vec![];
    let Some(mid) = mid_rt60(combined) else { return (problems, None) };
    let target = target_rt60(volume_m3);
    if let Some(target) = target {
        let volume = volume_m3.unwrap_or(0.0);
        if mid > 1.3 * target {
            problems.push(problem(
                if mid > 2.0 * target { "high" } else { "medium" },
                "rt60-live",
                format!(
                    "Room is too live: mid-band RT60 {mid:.2} s vs ~{target:.2} s recommended for {volume:.0} m3. Add absorption \
                     (panels at first reflection points, rugs, curtains) before relying on EQ."
                ),
            ));
        } else if mid < 0.6 * target {
            problems.push(problem(
                "low",
                "rt60-dead",
                format!(
                    "Room is quite dead: mid-band RT60 {mid:.2} s vs ~{target:.2} s typical for {volume:.0} m3. Fine for amplified \
                     sound; it may feel dry."
                ),
            ));
        }
    } else if mid > 1.2 {
        problems.push(problem("medium", "rt60-live", format!("Room is live: mid-band RT60 {mid:.2} s. Add absorption for clearer sound.")));
    } else if mid < 0.2 {
        problems.push(problem("low", "rt60-dead", format!("Room is very dead: RT60 {mid:.2} s.")));
    }
    if let Some(bass) = combined.band("125").and_then(|m| m.rt60) {
        if bass > 1.5 * mid && bass - mid > 0.15 {
            problems.push(problem(
                "medium",
                "rt60-bass",
                format!(
                    "Bass rings longer than mids (RT60 {bass:.2} s at 125 Hz vs {mid:.2} s): boomy low end; bass traps in corners \
                     help more than EQ."
                ),
            ));
        }
    }
    (problems, target)
}
