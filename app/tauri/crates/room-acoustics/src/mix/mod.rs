//! `analyzeMix`: what a mixing engineer reads off each channel and between channels, for the mixing agents.
//! - Per track: peak, true peak, RMS, crest, LUFS (integrated, loudest short-term, range), noise floor, how much it
//!   plays, clipping, a gate's work, the third-octave spectrum while it plays, ringing peaks (feedback-prone ones
//!   flagged) and build-ups.
//! - Between tracks: masking (bands where two play at once at about the same level); asked pairs: `delay` (GCC-PHAT
//!   time and polarity between two mics) and `prepost` (one channel before and after its processing: gain, EQ,
//!   compression, gate).
//!
//! Request: `{tracks: [{path, name?}], startS?, durationS?, pairs?: [{a, b, kind}], masking?}`. `startS` from the
//! files' start, or from their end when negative (-30: the last 30 s, for a recording still being written);
//! `durationS` 30 by default, at most 120. The host reads the files (`analyze_mix`'s `load`): a WAV still being
//! written, or an RF64 one, needs the host's reader.

pub mod bands;
mod compare;
mod delay;
mod frames;
mod levels;
mod loudness;
mod masking;
mod resonances;

use crate::util::{cancelled, user_error, Result};
use bands::{BANDS, CENTRES};
use frames::{analyse_frames, hop_levels, HOP};
use levels::{levels, playing_db, Levels};
use loudness::{loudness, Loudness};
use resonances::{buildups, ringing, Buildup, Ringing};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::BTreeMap;

pub const MAX_DURATION_S: f64 = 120.0;
const DEFAULT_DURATION_S: f64 = 30.0;
const MAX_TRACKS: usize = 64;
const MAX_PAIRS: usize = 32;
/// The stretch a delay is measured on: the loudest this-many seconds of the first track.
const DELAY_WINDOW_S: f64 = 5.0;
/// Quieter than this all through, a track is silent: nothing more to measure.
const SILENT_DB: f64 = -90.0;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TrackRef {
    pub path: String,
    pub name: Option<String>,
}

#[derive(Deserialize, Clone, Copy, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum PairKind {
    Delay,
    Prepost,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PairRef {
    pub a: usize,
    pub b: usize,
    pub kind: PairKind,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MixRequest {
    pub tracks: Vec<TrackRef>,
    pub start_s: Option<f64>,
    pub duration_s: Option<f64>,
    #[serde(default)]
    pub pairs: Vec<PairRef>,
    pub masking: Option<bool>,
}

/// What the host's reader gives back: the window's samples (mono), the file's rate, and where the window starts in
/// the file (seconds), once a negative start is resolved.
pub struct Loaded {
    pub samples: Vec<f32>,
    pub sample_rate: u32,
    pub start_s: f64,
}

/// One track's measures, with what masking and `prepost` read in time.
pub struct TrackMeasures {
    pub name: String,
    pub sample_rate: u32,
    pub frames: usize,
    pub peak_db: f64,
    pub rms_db: f64,
    pub crest_db: f64,
    pub playing_db: f64,
    pub loudness: Option<Loudness>,
    pub levels: Levels,
    pub band_db: [f64; BANDS],
    pub ringing: Vec<Ringing>,
    pub buildups: Vec<Buildup>,
    pub hop_db: Vec<f64>,
    pub band_frames: Vec<[f32; BANDS]>,
}

fn db(amplitude: f64) -> f64 {
    20.0 * amplitude.max(1e-10).log10()
}

fn round1(value: f64) -> Value {
    if value.is_finite() { json!((value * 10.0).round() / 10.0) } else { Value::Null }
}

pub fn measure_track(name: String, samples: &[f32], rate: u32) -> Result<TrackMeasures> {
    let peak = samples.iter().fold(0f32, |m, s| m.max(s.abs())) as f64;
    let rms = (samples.iter().map(|&s| (s as f64).powi(2)).sum::<f64>() / samples.len().max(1) as f64).sqrt();
    let hop_db = hop_levels(samples);
    let levels = levels(samples, &hop_db);
    let silent = db(peak) <= SILENT_DB;
    let frames = analyse_frames(samples, rate, hop_db, levels.active_db)?;
    let mut band_db = [f64::NEG_INFINITY; BANDS];
    if frames.welch_frames > 0 {
        let map = bands::bin_bands((frames.welch.len() - 1) * 2, rate);
        band_db = bands::band_power(&frames.welch, &map).map(crate::util::power_to_db);
    }
    let ringing = if silent || frames.welch_frames == 0 { vec![] } else { ringing(&frames.welch, rate) };
    let buildups = if silent || frames.welch_frames == 0 { vec![] } else { buildups(&band_db, &ringing) };
    Ok(TrackMeasures {
        name,
        sample_rate: rate,
        frames: samples.len(),
        peak_db: db(peak),
        rms_db: db(rms),
        crest_db: db(peak) - db(rms),
        playing_db: playing_db(&frames.hop_db, levels.active_db),
        loudness: if silent { None } else { Some(loudness(samples, rate)?) },
        levels,
        band_db,
        ringing,
        buildups,
        hop_db: frames.hop_db,
        band_frames: frames.band_db,
    })
}

impl TrackMeasures {
    pub fn to_json(&self, index: usize) -> Value {
        let silent = self.peak_db <= SILENT_DB;
        let loudness = self.loudness.as_ref();
        json!({
            "index": index,
            "name": self.name,
            "silent": silent,
            "peakDbfs": round1(self.peak_db),
            "truePeakDbtp": loudness.map_or(Value::Null, |l| round1(l.true_peak_db)),
            "rmsDbfs": round1(self.rms_db),
            "playingDbfs": round1(self.playing_db),
            "crestDb": round1(self.crest_db),
            "lufsIntegrated": loudness.and_then(|l| l.integrated).map_or(Value::Null, round1),
            "lufsShortTermMax": loudness.and_then(|l| l.short_term_max).map_or(Value::Null, round1),
            "loudnessRangeLu": loudness.and_then(|l| l.range_lu).map_or(Value::Null, round1),
            "noiseFloorDbfs": round1(self.levels.noise_floor_db),
            "activeShare": (self.levels.active_share * 100.0).round() / 100.0,
            "clipping": {"samples": self.levels.clipped_samples, "runs": self.levels.clipped_runs},
            "gate": {"closedShare": (self.levels.closed_share * 100.0).round() / 100.0, "openings": self.levels.openings},
            "bands": CENTRES.iter().zip(&self.band_db).map(|(hz, d)| json!({"hz": hz, "db": round1(*d)})).collect::<Vec<_>>(),
            "ringing": self.ringing,
            "buildups": self.buildups,
        })
    }

    /// Where the loudest `seconds` start, in seconds from the window's start.
    fn loudest_start_s(&self, seconds: f64) -> f64 {
        let hop_s = HOP as f64 / self.sample_rate as f64;
        let span = ((seconds / hop_s).round() as usize).max(1);
        if self.hop_db.len() <= span {
            return 0.0;
        }
        let power: Vec<f64> = self.hop_db.iter().map(|d| 10f64.powf(d / 10.0)).collect();
        let best = (0..=power.len() - span)
            .max_by(|&x, &y| power[x..x + span].iter().sum::<f64>().total_cmp(&power[y..y + span].iter().sum::<f64>()))
            .unwrap_or(0);
        best as f64 * hop_s
    }
}

/// Runs the request, reading each track through `load(path, startS, durationS)`.
pub fn analyze_mix(request: &Value, load: &dyn Fn(&str, f64, f64) -> Result<Loaded>) -> Result<Value> {
    let request: MixRequest = match serde_json::from_value(request.clone()) {
        Ok(r) => r,
        Err(error) => return user_error(format!("analyzeMix: {error}")),
    };
    if request.tracks.is_empty() || request.tracks.len() > MAX_TRACKS {
        return user_error(format!("analyzeMix takes 1 to {MAX_TRACKS} tracks"));
    }
    if request.pairs.len() > MAX_PAIRS {
        return user_error(format!("analyzeMix takes at most {MAX_PAIRS} pairs"));
    }
    if let Some(pair) = request.pairs.iter().find(|p| p.a >= request.tracks.len() || p.b >= request.tracks.len() || p.a == p.b) {
        return user_error(format!("pair {}-{} names a track that isn't there (0-based, two different ones)", pair.a, pair.b));
    }
    let duration = request.duration_s.unwrap_or(DEFAULT_DURATION_S);
    if !(duration > 0.0 && duration <= MAX_DURATION_S) {
        return user_error(format!("durationS must be over 0 and at most {MAX_DURATION_S}"));
    }
    let start = request.start_s.unwrap_or(0.0);
    let mut measured = Vec::with_capacity(request.tracks.len());
    let mut window_start = start;
    for (index, track) in request.tracks.iter().enumerate() {
        cancelled()?;
        let loaded = load(&track.path, start, duration)?;
        if loaded.samples.is_empty() {
            return user_error(format!("track {index} ({}) has no audio in that window", track.path));
        }
        window_start = loaded.start_s;
        let name = track.name.clone().unwrap_or_else(|| format!("Track {}", index + 1));
        measured.push(measure_track(name, &loaded.samples, loaded.sample_rate)?);
    }
    let mut pairs = Vec::new();
    for pair in &request.pairs {
        cancelled()?;
        let (a, b) = (&measured[pair.a], &measured[pair.b]);
        let result = match pair.kind {
            PairKind::Prepost => serde_json::to_value(compare::compare(a, b))?,
            PairKind::Delay => {
                let from = window_start + a.loudest_start_s(DELAY_WINDOW_S);
                let span = DELAY_WINDOW_S.min(duration);
                let (la, lb) = (load(&request.tracks[pair.a].path, from, span)?, load(&request.tracks[pair.b].path, from, span)?);
                serde_json::to_value(delay::delay(&la.samples, &lb.samples, la.sample_rate))?
            }
        };
        let mut entry = BTreeMap::new();
        entry.insert("a", json!(pair.a));
        entry.insert("b", json!(pair.b));
        entry.insert("kind", json!(if pair.kind == PairKind::Delay { "delay" } else { "prepost" }));
        let mut value = json!(entry);
        if let (Some(target), Value::Object(fields)) = (value.as_object_mut(), result) {
            target.extend(fields);
        }
        pairs.push(value);
    }
    let masking = if request.masking.unwrap_or(true) { serde_json::to_value(masking::masking(&measured))? } else { json!([]) };
    let rate = measured[0].sample_rate;
    Ok(json!({
        "sampleRate": rate,
        "startS": (window_start * 1000.0).round() / 1000.0,
        "durationS": (measured.iter().map(|t| t.frames).max().unwrap_or(0) as f64 / rate as f64 * 1000.0).round() / 1000.0,
        "tracks": measured.iter().enumerate().map(|(i, t)| t.to_json(i)).collect::<Vec<_>>(),
        "masking": masking,
        "pairs": pairs,
    }))
}
