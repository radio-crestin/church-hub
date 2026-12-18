//! Measurement-mic calibration: read a "freq dB [phase]" table (REW/miniDSP .cal/.txt/.frd, .csv) and correct
//! measurements with it. Importing other formats (.rtf, .ods, .xlsx, .zip) is the calibration import's job.

use crate::dsp::fft::{irfft, rfft, rfftfreq};
use crate::dsp::{stats, Complex64};
use crate::py;
use crate::util::{round, user_error, Result};
use regex::Regex;
use serde_json::{json, Map, Value};
use std::path::Path;
use std::sync::LazyLock;

static SENS_FACTOR: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)sens(?:itivity)?\s*factor\s*=?\s*([-+]?\d*\.?\d+)").unwrap());
static SERIAL: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)(?:SERNO|serial(?:\s*(?:no|number))?)\s*[:=#]?\s*([A-Za-z0-9-]{3,})").unwrap());
static NUMBER: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?").unwrap());
static ROW_START: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[-+]?\.?\d").unwrap());
static HEADER: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)\b(?:hz|freq(?:uency)?)\b").unwrap());

pub const MIN_POINTS: usize = 8;

/// Rows of "freq dB [phase]" (two or three numbers each).
pub type Rows = Vec<Vec<f64>>;

/// What a file says besides its table: the sensitivity factor and a serial number.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Info {
    pub sens_factor_db: Option<f64>,
    pub serial: Option<String>,
}

/// A mic's deviation from flat (dB) and, when known, its phase (unwrapped, in radians), by frequency.
#[derive(Debug, Clone)]
pub struct Calibration {
    pub freqs: Vec<f64>,
    pub deviation_db: Vec<f64>,
    pub phase: Option<Vec<f64>>,
    pub sensitivity_db: Option<f64>,
    pub path: Option<String>,
    /// Extra keys for the summary (sourceFile, member, type, serial, orientationDeg, or the manifest's dict).
    pub meta: Map<String, Value>,
}

/// np.unwrap of radians.
pub fn unwrap(p: &[f64]) -> Vec<f64> {
    use std::f64::consts::PI;
    let mut out = p.to_vec();
    let mut correction = 0.0;
    for i in 1..p.len() {
        let dd = p[i] - p[i - 1];
        let mut ddmod = (dd + PI).rem_euclid(2.0 * PI) - PI;
        if ddmod == -PI && dd > 0.0 {
            ddmod = PI;
        }
        if dd.abs() >= PI {
            correction += ddmod - dd;
        }
        out[i] = p[i] + correction;
    }
    out
}

impl Calibration {
    pub fn new(freqs: &[f64], deviation_db: &[f64], phase_deg: Option<&[f64]>, sensitivity_db: Option<f64>, path: Option<String>, meta: Map<String, Value>) -> Self {
        let mut order: Vec<usize> = (0..freqs.len()).collect();
        order.sort_by(|&a, &b| freqs[a].total_cmp(&freqs[b]));
        let pick = |v: &[f64]| order.iter().map(|&i| v[i]).collect::<Vec<_>>();
        let phase = phase_deg.map(|p| unwrap(&pick(p).iter().map(|d| d.to_radians()).collect::<Vec<_>>()));
        Self { freqs: pick(freqs), deviation_db: pick(deviation_db), phase, sensitivity_db, path, meta }
    }

    pub fn has_phase(&self) -> bool {
        self.phase.is_some()
    }

    fn log_freqs(&self) -> Vec<f64> {
        self.freqs.iter().map(|f| f.log10()).collect()
    }

    /// Mic deviation interpolated on log frequency; held constant beyond the file's range.
    pub fn deviation_at(&self, freqs: &[f64]) -> Vec<f64> {
        let xp = self.log_freqs();
        freqs.iter().map(|f| stats::interp(f.max(1e-3).log10(), &xp, &self.deviation_db)).collect()
    }

    /// Mic phase (radians) on log frequency, faded to 0 toward DC below the file's range.
    pub fn phase_at(&self, freqs: &[f64]) -> Vec<f64> {
        let xp = self.log_freqs();
        let phase = self.phase.as_deref().unwrap_or(&[]);
        freqs
            .iter()
            .map(|&f| {
                let p = stats::interp(f.max(1e-3).log10(), &xp, phase);
                if f < self.freqs[0] { p * (f / self.freqs[0]) } else { p }
            })
            .collect()
    }

    /// Remove the mic's own response from a measured magnitude.
    pub fn apply(&self, freqs: &[f64], magnitude_db: &[f64]) -> Vec<f64> {
        magnitude_db.iter().zip(self.deviation_at(freqs)).map(|(m, d)| m - d).collect()
    }

    /// Divide the mic's complex response (magnitude and phase) out of an impulse response.
    pub fn correct_ir(&self, ir: &[f64], fs: u32) -> Vec<f64> {
        let n = 2f64.powf((ir.len() as f64).log2().ceil()) as usize;
        let f = rfftfreq(n, 1.0 / fs as f64);
        let deviation = self.deviation_at(&f);
        let phase = self.phase_at(&f);
        let top_hz = self.freqs[self.freqs.len() - 1];
        let nyquist = f[f.len() - 1];
        let mut response: Vec<Complex64> = deviation
            .iter()
            .zip(&phase)
            .map(|(d, p)| Complex64::new(0.0, *p).exp() * 10f64.powf(d / 20.0))
            .collect();
        // Fade the phase out above the file's range so the Nyquist bin stays real.
        for (k, r) in response.iter_mut().enumerate() {
            if f[k] > top_hz {
                let fade = ((nyquist - f[k]) / (nyquist - top_hz).max(1e-9)).clamp(0.0, 1.0);
                *r = Complex64::from_polar(r.norm(), r.arg() * fade);
            }
        }
        response[0] = Complex64::new(response[0].norm(), 0.0);
        let spectrum: Vec<Complex64> = rfft(ir, n).iter().zip(&response).map(|(s, r)| s / r).collect();
        let mut out = irfft(&spectrum, n);
        out.truncate(ir.len());
        out
    }

    pub fn summary(&self) -> Map<String, Value> {
        let max_deviation = self.deviation_db.iter().fold(0.0f64, |m, v| m.max(v.abs()));
        let mut out = Map::new();
        out.insert("path".into(), json!(self.path));
        out.insert("points".into(), json!(self.freqs.len()));
        out.insert("minHz".into(), json!(self.freqs[0]));
        out.insert("maxHz".into(), json!(self.freqs[self.freqs.len() - 1]));
        out.insert("maxDeviationDb".into(), json!(round(max_deviation, 2)));
        out.insert("hasPhase".into(), json!(self.has_phase()));
        out.insert("sensFactorDb".into(), json!(self.sensitivity_db));
        for (k, v) in &self.meta {
            out.insert(k.clone(), v.clone());
        }
        out
    }
}

// ---------- reading any format ----------

pub fn numbers_in(line: &str) -> Vec<f64> {
    NUMBER.find_iter(line).filter_map(|m| m.as_str().parse().ok()).collect()
}

/// 'freq dB [phase]' rows from line-structured text (REW .cal/.frd, CSV); headers and comments skipped.
pub fn rows_from_lines(text: &str) -> Rows {
    let mut rows = vec![];
    for raw in py::splitlines(text) {
        let line = raw.trim();
        if line.is_empty() || ["*", "#", ";", "\"", "'", "//"].iter().any(|p| line.starts_with(p)) || SENS_FACTOR.is_match(line) {
            continue;
        }
        if !ROW_START.is_match(line) {
            continue;
        }
        // A comma is a separator when the line also has decimal points, else it is the decimal mark.
        let normalised = if line.contains(',') && line.contains('.') { line.replace(',', " ") } else { line.replace(',', ".") };
        let values = numbers_in(&normalised);
        if values.len() >= 2 && values[0] > 0.0 {
            rows.push(values[..values.len().min(3)].to_vec());
        }
    }
    rows
}

/// Triplets or pairs from one long run of numbers (e.g. an RTF table converted to text loses its rows).
pub fn rows_from_flat(numbers: &[f64]) -> Rows {
    let mut best: Rows = vec![];
    for width in [3usize, 2] {
        for start in 0..width {
            let run = numbers.get(start..).unwrap_or(&[]);
            let mut usable: Rows = vec![];
            for row in run.chunks_exact(width) {
                if row[0] <= 0.0 || usable.last().is_some_and(|last| row[0] <= last[0]) || row[1].abs() > 60.0 {
                    break;
                }
                usable.push(row.to_vec());
            }
            if usable.len() > best.len() {
                best = usable;
            }
        }
    }
    best
}

fn increasing(rows: &Rows) -> bool {
    rows.windows(2).all(|w| w[1][0] > w[0][0])
}

/// (rows, info) from any text: line rows when they hold up, else the flattened-number fallback.
pub fn table_from_text(text: &str) -> (Rows, Info) {
    let mut info = Info::default();
    if let Some(c) = SENS_FACTOR.captures(text) {
        info.sens_factor_db = c[1].parse().ok();
    }
    if let Some(c) = SERIAL.captures(text) {
        info.serial = Some(c[1].to_string());
    }
    let rows = rows_from_lines(text);
    if rows.len() >= MIN_POINTS && increasing(&rows) {
        return (rows, info);
    }
    let body = match HEADER.find(text) {
        Some(m) => &text[m.end()..],
        None => text,
    };
    let flat = rows_from_flat(&numbers_in(body));
    (if flat.len() > rows.len() { flat } else { rows }, info)
}

// ---------- loading the normalised file for analysis ----------

pub fn parse_calibration_text(text: &str, path: Option<String>, meta: Map<String, Value>) -> Result<Calibration> {
    let (rows, info) = table_from_text(text);
    if rows.len() < 2 {
        return user_error(format!("Calibration file has fewer than two 'freq dB' rows: {}", path.as_deref().unwrap_or("<text>")));
    }
    let has_phase = rows.iter().all(|r| r.len() > 2);
    let column = |k: usize| rows.iter().map(|r| r[k]).collect::<Vec<f64>>();
    let phases = has_phase.then(|| column(2));
    Ok(Calibration::new(&column(0), &column(1), phases.as_deref(), info.sens_factor_db, path, meta))
}

/// The normalised calibration file an analysis uses (None when no path is given).
pub fn load_calibration(path: Option<&str>, meta: Option<&Value>) -> Result<Option<Calibration>> {
    let Some(path) = path.filter(|p| !p.is_empty()) else { return Ok(None) };
    if !Path::new(path).exists() {
        return user_error(format!("Calibration file not found: {path}"));
    }
    let bytes = std::fs::read(path)?;
    let text = String::from_utf8_lossy(&bytes);
    let meta = meta.and_then(Value::as_object).cloned().unwrap_or_default();
    Ok(Some(parse_calibration_text(&text, Some(py::abspath(path)), meta)?))
}
