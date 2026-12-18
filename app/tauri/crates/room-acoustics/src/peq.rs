//! Parametric EQ suggestions that prefer cuts and never fill room nulls (peq.py).
//!
//! Rules:
//! - the target is the response's own 200 Hz-2 kHz level (or a band chosen by the caller), flat or "house" tilt;
//! - nulls (deep narrow or position-dependent dips below the transition frequency) get zero weight and no boost
//!   may raise them by more than 1 dB;
//! - boosts are at most +3 dB and broad (Q <= 1), stay an octave inside the speaker's passband and never lift
//!   anything outside it (no boosting below a speaker's low-frequency roll-off or above a sub's low-pass);
//! - above the transition frequency only gentle broad bands.

use crate::dsp::nelder_mead::{self, Options};
use crate::dsp::stats;
use crate::filters::{bands_db, biquad_db, BandSpec};
use crate::modes::baseline_db;
use crate::spectrum::band_mean_db;
use crate::util::{round, user_error, Result};
use serde_json::{json, Value};

const Q_RANGE: (f64, f64) = (0.3, 10.0);
const GAIN_RANGE: (f64, f64) = (-15.0, 15.0);
const MAX_BOOST_DB: f64 = 3.0;
const MAX_BOOST_Q: f64 = 1.0;
const HIGH_REGION_MAX_GAIN: f64 = 4.0;
const HIGH_REGION_MAX_Q: f64 = 2.0;
const NULL_PROTECT_DB: f64 = 1.0;
const MIN_IMPROVEMENT_DB: f64 = 0.15;

/// The options peq reads from the analysis options: maxPeqBands, targetCurve, minFreq, maxFreq.
#[derive(Debug, Clone)]
pub struct PeqOptions {
    pub max_bands: usize,
    pub target_curve: String,
    pub min_freq: f64,
    pub max_freq: f64,
}

impl Default for PeqOptions {
    fn default() -> Self {
        Self { max_bands: 6, target_curve: "flat".into(), min_freq: 20.0, max_freq: 20000.0 }
    }
}

impl PeqOptions {
    pub fn from_json(options: &Value) -> Self {
        let number = |key: &str, default: f64| -> f64 {
            match options.get(key) {
                Some(Value::Number(n)) => n.as_f64().unwrap_or(default),
                Some(Value::String(s)) => s.trim().parse().unwrap_or(default),
                _ => default,
            }
        };
        Self {
            max_bands: number("maxPeqBands", 6.0) as usize,
            target_curve: options.get("targetCurve").and_then(Value::as_str).unwrap_or("flat").to_string(),
            min_freq: number("minFreq", 20.0),
            max_freq: number("maxFreq", 20000.0),
        }
    }
}

/// Clip like np.clip (max then min, so an inverted range gives the upper bound).
fn clip(x: f64, lo: f64, hi: f64) -> f64 {
    x.max(lo).min(hi)
}

/// Target shape in dB relative to the reference level.
pub fn target_curve(grid: &[f64], kind: &str) -> Vec<f64> {
    grid.iter()
        .map(|&f| if kind == "house" && f > 1000.0 { -(f.max(1000.0) / 1000.0).log2() } else { 0.0 })
        .collect()
}

/// Contiguous range around the reference band where the response stays within drop_db of its level.
/// Judged on the running median so a deep narrow null (a room effect) doesn't end the speaker's passband.
pub fn find_passband(grid: &[f64], magnitude_db: &[f64], ref_band: (f64, f64), ref_level: f64, drop_db: f64) -> (f64, f64) {
    let centre_freq = (ref_band.0 * ref_band.1).sqrt();
    let centre = stats::argmin(&grid.iter().map(|f| (f - centre_freq).abs()).collect::<Vec<_>>());
    let inside: Vec<bool> = baseline_db(grid, magnitude_db, 0.5).iter().map(|&b| b >= ref_level - drop_db).collect();
    let mut lo = centre;
    while lo > 0 && inside[lo - 1] {
        lo -= 1;
    }
    let mut hi = centre;
    while hi < grid.len() - 1 && inside[hi + 1] {
        hi += 1;
    }
    (grid[lo], grid[hi])
}

pub struct PeqDesigner<'a> {
    grid: &'a [f64],
    pub response: Vec<f64>,
    transition: f64,
    nulls: Vec<f64>,
    fs: f64,
    max_bands: usize,
    pub ref_level: f64,
    pub target: Vec<f64>,
    pub passband: (f64, f64),
    weight: Vec<f64>,
    error: Vec<f64>,
}

impl<'a> PeqDesigner<'a> {
    /// `nulls`: frequencies EQ must not fill.
    pub fn new(grid: &'a [f64], response_db: &[f64], transition_hz: f64, nulls: &[f64], options: &PeqOptions, ref_band: (f64, f64), sample_rate: f64) -> Self {
        let response = response_db.to_vec();
        let ref_level = band_mean_db(grid, &response, ref_band.0, ref_band.1);
        let target: Vec<f64> = target_curve(grid, &options.target_curve).iter().map(|t| ref_level + t).collect();
        let (lo, hi) = find_passband(grid, &response, ref_band, ref_level, 10.0);
        let mut designer = Self {
            grid,
            response,
            transition: transition_hz,
            nulls: nulls.to_vec(),
            fs: sample_rate,
            max_bands: options.max_bands,
            ref_level,
            target,
            passband: (lo.max(options.min_freq), hi.min(options.max_freq)),
            weight: vec![],
            error: vec![],
        };
        designer.weight = designer.weights();
        designer.error = (0..grid.len())
            .map(|i| (designer.response[i] - designer.target[i]) * if designer.weight[i] > 0.0 { 1.0 } else { 0.0 })
            .collect();
        designer
    }

    fn weights(&self) -> Vec<f64> {
        let (lo, hi) = self.passband;
        self.grid
            .iter()
            .map(|&f| {
                let near_null = self.nulls.iter().any(|&n| (f / n).log2().abs() < 1.0 / 6.0);
                if f >= lo && f <= hi && !near_null { 1.0 } else { 0.0 }
            })
            .collect()
    }

    pub fn cost(&self, eq_db: &[f64]) -> f64 {
        let squares: Vec<f64> = (0..self.grid.len()).map(|i| ((self.error[i] + eq_db[i]) * self.weight[i]).powi(2)).collect();
        (stats::sum(&squares) / stats::sum(&self.weight).max(1.0)).sqrt()
    }

    /// (gain range, Q range) for a band at freq with a cut (gain<0) or boost.
    fn limits(&self, freq: f64, gain: f64) -> ((f64, f64), (f64, f64)) {
        if gain >= 0.0 {
            return ((0.0, MAX_BOOST_DB), (Q_RANGE.0, MAX_BOOST_Q));
        }
        if freq > self.transition {
            return ((-HIGH_REGION_MAX_GAIN, 0.0), (Q_RANGE.0, HIGH_REGION_MAX_Q));
        }
        ((GAIN_RANGE.0, 0.0), Q_RANGE)
    }

    fn clamp(&self, kind: &str, freq: f64, gain: f64, q: f64, boost: bool) -> BandSpec {
        let (lo, hi) = self.passband;
        let freq = clip(freq, lo.max(20.0), hi.min(20000.0));
        let ((g_lo, g_hi), (q_lo, mut q_hi)) = self.limits(freq, if boost { 1.0 } else { -1.0 });
        if kind != "PEQ" {
            q_hi = q_hi.min(1.0);
        }
        BandSpec { kind: kind.to_string(), freq_hz: freq, gain_db: clip(gain, g_lo, g_hi), q: clip(q, q_lo, q_hi) }
    }

    pub fn band_db(&self, band: &BandSpec) -> Vec<f64> {
        biquad_db(&band.kind, band.freq_hz, band.gain_db, band.q, self.grid, self.fs).expect("known filter type")
    }

    /// A boost centred near the passband edges, or one that lifts the response outside the passband.
    fn unsafe_boost(&self, band: &BandSpec) -> bool {
        if band.gain_db <= 0.0 {
            return false;
        }
        let (lo, hi) = self.passband;
        if band.kind == "LShv" || !(2.0 * lo <= band.freq_hz && band.freq_hz <= hi / 2.0) {
            return true;
        }
        let db = self.band_db(band);
        self.grid.iter().zip(&db).any(|(&f, &v)| (f < lo || f > hi) && v > NULL_PROTECT_DB)
    }

    /// Boost bands must not add up past MAX_BOOST_DB anywhere.
    fn stacked_boost(&self, eq_db: &[f64], band: &BandSpec) -> bool {
        let db = self.band_db(band);
        stats::max(&eq_db.iter().zip(&db).map(|(a, b)| a + b).collect::<Vec<_>>()) > MAX_BOOST_DB + 0.05
    }

    /// A boost that, with the EQ already chosen (`eq_db`), lifts a null by more than NULL_PROTECT_DB: two boosts
    /// beside one null can each stay under it and still fill it together.
    fn raises_null(&self, band: &BandSpec, eq_db: &[f64]) -> bool {
        if band.gain_db <= 0.0 || self.nulls.is_empty() {
            return false;
        }
        let db = biquad_db(&band.kind, band.freq_hz, band.gain_db, band.q, &self.nulls, self.fs).expect("known filter type");
        db.iter().zip(&self.nulls).any(|(&v, &f)| v + self.eq_at(eq_db, f) > NULL_PROTECT_DB)
    }

    /// The EQ so far at a frequency: its value at the nearest grid point at or above it.
    fn eq_at(&self, eq_db: &[f64], freq: f64) -> f64 {
        let i = self.grid.partition_point(|&g| g < freq).min(self.grid.len().saturating_sub(1));
        eq_db.get(i).copied().unwrap_or(0.0)
    }

    fn unacceptable(&self, candidate: &BandSpec, eq_db: &[f64], boost: bool) -> bool {
        self.raises_null(candidate, eq_db) || self.unsafe_boost(candidate) || (boost && self.stacked_boost(eq_db, candidate))
    }

    /// Nelder-Mead on (log2 f, gain, log2 Q) inside the limits for this band's kind.
    fn refine(&self, band: &BandSpec, eq_db: &[f64], boost: bool) -> Option<BandSpec> {
        let build = |params: &[f64]| {
            let log_f = clip(params[0], 20f64.log2(), 20000f64.log2());
            let log_q = clip(params[2], Q_RANGE.0.log2(), Q_RANGE.1.log2());
            self.clamp(&band.kind, 2f64.powf(log_f), params[1], 2f64.powf(log_q), boost)
        };
        let objective = |params: &[f64]| {
            let candidate = build(params);
            let penalty = if self.unacceptable(&candidate, eq_db, boost) { 100.0 } else { 0.0 };
            let total: Vec<f64> = eq_db.iter().zip(self.band_db(&candidate)).map(|(a, b)| a + b).collect();
            self.cost(&total) + penalty
        };
        let start = [band.freq_hz.log2(), band.gain_db, band.q.log2()];
        let (x, _) = nelder_mead::minimize(objective, &start, &Options { xatol: 0.01, fatol: 0.005, maxiter: 300 });
        let best = build(&x);
        (!self.unacceptable(&best, eq_db, boost)).then_some(best)
    }

    /// Starting points: cut the biggest peak, broad boost of the deepest broad hole, shelves.
    fn candidates(&self, residual: &[f64]) -> Vec<(BandSpec, bool)> {
        let grid = self.grid;
        let weighted: Vec<f64> = residual.iter().zip(&self.weight).map(|(r, w)| r * w).collect();
        let mut found = vec![];
        let i = stats::argmax(&weighted);
        if weighted[i] > 1.0 {
            found.push((BandSpec { kind: "PEQ".into(), freq_hz: grid[i], gain_db: -weighted[i], q: self.peak_q(&weighted, i) }, false));
        }
        let ppo = 1.0 / (grid[1] / grid[0]).log2();
        let broad = moving_average_same(&weighted, ppo as usize);
        let j = stats::argmin(&broad);
        if broad[j] < -1.5 && self.weight[j] > 0.0 {
            found.push((BandSpec { kind: "PEQ".into(), freq_hz: grid[j], gain_db: MAX_BOOST_DB.min(-broad[j]), q: 0.7 }, true));
        }
        let (lo, hi) = self.passband;
        for (kind, corner) in [("HShv", 4000.0), ("LShv", 150.0)] {
            let in_region = |f: f64| if kind == "HShv" { f >= 4000.0 } else { f <= 150.0 };
            let values: Vec<f64> = (0..grid.len()).filter(|&k| in_region(grid[k]) && self.weight[k] > 0.0).map(|k| residual[k]).collect();
            if values.len() < 3 || !(lo < corner && corner < hi) {
                continue;
            }
            let mean = stats::mean(&values);
            if mean.abs() >= 1.5 {
                found.push((BandSpec { kind: kind.into(), freq_hz: corner, gain_db: -mean, q: 0.7 }, mean < 0.0));
            }
        }
        found
    }

    fn peak_q(&self, weighted: &[f64], i: usize) -> f64 {
        let half = weighted[i] / 2.0;
        let mut lo = i;
        while lo > 0 && weighted[lo - 1] > half {
            lo -= 1;
        }
        let mut hi = i;
        while hi < weighted.len() - 1 && weighted[hi + 1] > half {
            hi += 1;
        }
        let n = self.grid.len();
        let bandwidth = self.grid[(hi + 1).min(n - 1)] - self.grid[lo.saturating_sub(1)];
        clip(self.grid[i] / bandwidth.max(1e-3), Q_RANGE.0, Q_RANGE.1)
    }

    /// The chosen bands (sorted by frequency, with their reasons) and their summed response.
    pub fn design(&self) -> (Vec<(BandSpec, Reason)>, Vec<f64>) {
        let mut bands: Vec<(BandSpec, Reason)> = vec![];
        let mut eq_db = vec![0.0; self.grid.len()];
        let mut current = self.cost(&eq_db);
        while bands.len() < self.max_bands {
            let residual: Vec<f64> = self.error.iter().zip(&eq_db).map(|(e, q)| e + q).collect();
            let mut best: Option<(f64, f64, BandSpec)> = None;
            for (start, boost) in self.candidates(&residual) {
                let clamped = self.clamp(&start.kind, start.freq_hz, start.gain_db, start.q, boost);
                let Some(band) = self.refine(&clamped, &eq_db, boost) else { continue };
                if band.gain_db.abs() < 0.5 {
                    continue;
                }
                let with: Vec<f64> = eq_db.iter().zip(self.band_db(&band)).map(|(a, b)| a + b).collect();
                let improvement = current - self.cost(&with);
                let score = improvement * if boost { 0.5 } else { 1.0 };
                // Python's max() keeps the first of equal scores.
                if best.as_ref().is_none_or(|(s, _, _)| score > *s) {
                    best = Some((score, improvement, band));
                }
            }
            let Some((_, improvement, band)) = best else { break };
            if improvement < MIN_IMPROVEMENT_DB {
                break;
            }
            let reason = self.reason(&band);
            eq_db = eq_db.iter().zip(self.band_db(&band)).map(|(a, b)| a + b).collect();
            bands.push((band, reason));
            current = self.cost(&eq_db);
        }
        bands.sort_by(|a, b| a.0.freq_hz.total_cmp(&b.0.freq_hz));
        (bands, eq_db)
    }

    fn reason(&self, band: &BandSpec) -> Reason {
        let f = band.freq_hz;
        let cut = band.gain_db < 0.0;
        let (text, key) = match band.kind.as_str() {
            "HShv" => (format!("{} the top end above {f:.0} Hz", if cut { "tame" } else { "lift" }), if cut { "tameTop" } else { "liftTop" }),
            "LShv" => (format!("{} the low end below {f:.0} Hz", if cut { "reduce" } else { "lift" }), if cut { "reduceLow" } else { "liftLow" }),
            _ if cut => {
                let resonance = f <= self.transition;
                let region = if resonance { "room resonance" } else { "broad excess" };
                (format!("cut {region} around {f:.0} Hz"), if resonance { "cutResonance" } else { "cutExcess" })
            }
            _ => (format!("broad gentle lift of a wide dip around {f:.0} Hz"), "liftDip"),
        };
        Reason { text, said: json!({"key": format!("measure.band.{key}"), "params": {"freq": f.round()}}) }
    }
}

/// np.convolve(x, ones(n) / n, mode="same").
fn moving_average_same(x: &[f64], n: usize) -> Vec<f64> {
    let n = n.max(1);
    let weight = 1.0 / n as f64;
    let left = n / 2;
    (0..x.len())
        .map(|k| {
            let lo = k as isize - left as isize;
            (0..n)
                .filter_map(|j| {
                    let i = lo + j as isize;
                    (i >= 0 && (i as usize) < x.len()).then(|| x[i as usize] * weight)
                })
                .sum()
        })
        .collect()
}

/// Why a band is there: in English (`text`, as the Python says it), and as the key and params the app says it
/// with in the person's language (`said`, a PlanText under the client's `plan.measure.band.*`).
#[derive(Debug, Clone)]
pub struct Reason {
    pub text: String,
    pub said: Value,
}

/// A designed band rounded like the Python's round_band.
pub fn round_band(band: &BandSpec, reason: &Reason) -> (BandSpec, Reason) {
    let rounded = BandSpec { kind: band.kind.clone(), freq_hz: round(band.freq_hz, 1), gain_db: round(band.gain_db, 1), q: round(band.q, 2) };
    (rounded, reason.clone())
}

/// A band as the Python's dict: its reason in English only.
pub fn band_json(band: &BandSpec, reason: &Reason) -> Value {
    json!({"type": band.kind, "freqHz": band.freq_hz, "gainDb": band.gain_db, "q": band.q, "reason": reason.text})
}

/// A band from its JSON ({type: "PEQ" | "LShv" | "HShv", freqHz, gainDb, q}), checked for finite, positive values.
pub fn band_spec(band: &Value) -> Result<BandSpec> {
    let number = |key: &str| band.get(key).and_then(Value::as_f64).filter(|v| v.is_finite());
    let kind = band.get("type").and_then(Value::as_str).unwrap_or("PEQ");
    match (number("freqHz"), number("gainDb"), number("q")) {
        (Some(freq_hz), Some(gain_db), Some(q)) if freq_hz > 0.0 && q > 0.0 => Ok(BandSpec { kind: kind.to_string(), freq_hz, gain_db, q }),
        _ => user_error(format!("an EQ band needs a positive freqHz and q and a gainDb: {band}")),
    }
}

/// design_peq's result.
#[derive(Debug, Clone)]
pub struct PeqResult {
    pub bands: Vec<(BandSpec, Reason)>,
    pub predicted_db: Vec<f64>,
    pub target_db: Vec<f64>,
    pub ref_level_db: f64,
    pub passband: (f64, f64),
    pub rms_error_before_db: f64,
    pub rms_error_after_db: f64,
}

impl PeqResult {
    /// The Python's design_peq dict, unrounded.
    pub fn to_json(&self) -> Value {
        json!({
            "bands": self.bands.iter().map(|(b, r)| band_json(b, r)).collect::<Vec<_>>(),
            "predictedDb": self.predicted_db, "targetDb": self.target_db, "refLevelDb": self.ref_level_db,
            "passband": [self.passband.0, self.passband.1],
            "rmsErrorBeforeDb": self.rms_error_before_db, "rmsErrorAfterDb": self.rms_error_after_db,
        })
    }
}

pub fn design_peq(grid: &[f64], response_db: &[f64], transition_hz: f64, nulls: &[f64], options: &PeqOptions, ref_band: (f64, f64), sample_rate: f64) -> PeqResult {
    let designer = PeqDesigner::new(grid, response_db, transition_hz, nulls, options, ref_band, sample_rate);
    let (bands, eq_db) = designer.design();
    let bands: Vec<(BandSpec, Reason)> = bands.iter().map(|(b, r)| round_band(b, r)).collect();
    let specs: Vec<BandSpec> = bands.iter().map(|(b, _)| b.clone()).collect();
    let applied = bands_db(&specs, grid, sample_rate).expect("known filter types");
    PeqResult {
        predicted_db: designer.response.iter().zip(applied).map(|(r, a)| r + a).collect(),
        target_db: designer.target.clone(),
        ref_level_db: designer.ref_level,
        passband: designer.passband,
        rms_error_before_db: designer.cost(&vec![0.0; grid.len()]),
        rms_error_after_db: designer.cost(&eq_db),
        bands,
    }
}

