//! Analyse a set of captures (speakers x mic positions) into results and suggestions (analyze.py): per speaker the
//! frequency response, level, arrival and polarity, PEQ, delay and gain; the room's RT60 and modes; placement advice.
//!
//! Speakers, mics and per-speaker results stay JSON objects like the Python's dicts, in the same key order,
//! so results.json reads the same.

use crate::calibration::{load_calibration, Calibration};
use crate::capture_ir::capture_ir;
use crate::capture_quality::{hidden_dips_problem, DipLimits};
use crate::crossover as xover;
use crate::dsp::{stats, Complex64};
use crate::filters::OCTAVE_BANDS;
use crate::geometry::{distance, vec, RoomModel};
use crate::modes::{find_extrema, find_nulls, merge_room_modes, nearest_mode, Extremum};
use crate::peq::{band_json, design_peq, find_passband, PeqOptions};
use crate::placement::{aim_check, listener_checks, sbir_moves, seat_search, stereo_triangle, sub_search, symmetry_checks};
use crate::predicted_rt60::eyring_rt60;
use crate::profiles::{crossover_from_profiles, profile_problems};
use crate::py;
use crate::signals::SweepSpec;
use crate::reflections::early_reflections;
use crate::reverb::{assess as assess_rt60, band_rt60, combine as combine_rt60, ir_snr, mid_rt60, BandRt60, DecayMetrics, IrSnr};
use crate::roommodes::{predict_modes, Modes};
use crate::sbir::speaker_sbir;
use crate::spectrum::{band_mean_db, gated_response_db, log_grid, power_average_db, smoothed_db, smoothing_fraction, transfer_function, variable_smoothing_db};
use crate::timing::{arrival, relative_polarity, Arrival, Polarity};
use crate::util::{cancelled, log, power_to_db, round, rounded, user_error, Result, SPEED_OF_SOUND};
use crate::value::truthy;
use crate::vec3::Vec3;
use serde_json::{json, Map, Value};

const SUB_REF_BAND: (f64, f64) = (40.0, 100.0);
const MAIN_REF_BAND: (f64, f64) = (200.0, 2000.0);
const LEVEL_BAND: (f64, f64) = (500.0, 2000.0);
const DISTANCE_TOLERANCE_M: f64 = 0.3;
const GRID_MODES_MAX_HZ: f64 = 200.0;
/// A relative polarity below this is the room talking, not the wiring: no flip is suggested from it.
const CLEAR_POLARITY: f64 = 0.6;
const MAIN_PREFERENCE: [&str; 8] = ["main-left", "main-right", "center", "fill", "other", "monitor", "surround-left", "surround-right"];

fn default_options() -> Map<String, Value> {
    let defaults = json!({"smoothing": "1/6", "maxPeqBands": 6, "minFreq": 20, "maxFreq": 20000, "transitionHz": null,
                          "crossoverHz": null, "targetCurve": "flat"});
    defaults.as_object().unwrap().clone()
}

fn role_group(role: &str) -> Option<&'static str> {
    Some(match role {
        "main-left" | "main-right" | "center" => "mains",
        "sub" => "subs",
        "surround-left" | "surround-right" => "surrounds",
        "monitor" => "monitors",
        "fill" => "fills",
        _ => return None,
    })
}

fn text<'a>(v: &'a Value, key: &str) -> &'a str {
    v.get(key).and_then(Value::as_str).unwrap_or("")
}

fn num(v: &Value, key: &str) -> f64 {
    v.get(key).and_then(Value::as_f64).unwrap_or(f64::NAN)
}

fn group_of(speaker: &Value) -> String {
    match speaker.get("group").filter(|g| truthy(g)) {
        Some(Value::String(g)) => g.clone(),
        Some(other) => other.to_string(),
        None => role_group(text(speaker, "role")).unwrap_or("other").to_string(),
    }
}

/// [rounded(v, digits) for v in values].
fn r2(values: &[f64], digits: i32) -> Value {
    Value::Array(values.iter().map(|&v| rounded(v, digits)).collect())
}

fn problem(severity: &str, kind: &str, message: String) -> Value {
    json!({"severity": severity, "kind": kind, "message": message})
}

/// The position of a speaker or mic when it has a usable one.
fn position(item: Option<&Value>) -> Option<&Value> {
    item.and_then(|i| i.get("position")).filter(|p| truthy(p))
}

/// Insert keeping the first key's place, like assigning to a Python dict.
fn insert_ordered<T>(list: &mut Vec<(String, T)>, key: &str, value: T) {
    match list.iter_mut().find(|(k, _)| k == key) {
        Some(slot) => slot.1 = value,
        None => list.push((key.to_string(), value)),
    }
}

pub struct Capture {
    pub speaker_id: String,
    pub mic_id: String,
    pub ir: Vec<f64>,
    pub fs: u32,
    pub synchronized: bool,
    pub latency_compensated: bool,
    pub timing: Arrival,
    /// The sign of the direct sound once every flip the capture recorded in the chain is taken back out.
    pub polarity: Polarity,
    pub chain: Value,
    pub chain_flips: bool,
    pub arrival_ms: f64,
    pub onset_ms: f64,
    /// How much louder the stimulus's route made this capture than the speaker plays in a show (a hard-panned
    /// linked send: +3 dB on an XR18), taken out of its level so speakers on different routes match.
    pub level_offset_db: f64,
    freqs: Vec<f64>,
    spectrum: Vec<Complex64>,
    calibration_magnitude_only: Option<Calibration>,
    pub rt: BandRt60,
    pub dynamic_range_db: f64,
    /// The capture's peak-to-noise per band (manifest `irSnrDb`, from capture.json, else read here from a recorded
    /// sweep's IR): how deep a dip it can show.
    pub ir_snr: Option<IrSnr>,
}

impl Capture {
    fn new(entry: &Value, speaker: &Value, calibration: Option<&Calibration>) -> Result<Self> {
        let (mut ir, fs) = capture_ir(entry)?;
        if let Some(cal) = calibration.filter(|c| c.has_phase()) {
            ir = cal.correct_ir(&ir, fs);
        }
        let is_sub = text(speaker, "role") == "sub";
        let timing = arrival(&ir, fs, if is_sub { Some(true) } else { None });
        let chain = entry.get("chain").cloned().unwrap_or(Value::Null);
        let chain_flips = chain_flips(&chain);
        let polarity = if chain_flips { timing.polarity.flipped() } else { timing.polarity.clone() };
        let offset = match entry.get("arrivalMs").filter(|v| !v.is_null()) {
            Some(v) => timing.peak_ms - crate::value::number(v).unwrap_or(f64::NAN),
            None => 0.0,
        };
        let (freqs, spectrum) = transfer_function(&ir, fs, 0.5);
        let rt = band_rt60(&ir, fs, timing.peak_index);
        let dynamic_range_db = dynamic_range(&ir);
        let ir_snr = match IrSnr::from_json(entry.get("irSnrDb")) {
            Some(given) => Some(given),
            None => recorded_ir_snr(entry, &ir, fs, &timing)?,
        };
        Ok(Self {
            speaker_id: text(entry, "speakerId").to_string(),
            mic_id: text(entry, "micPositionId").to_string(),
            synchronized: entry.get("synchronized") != Some(&Value::Bool(false)),
            latency_compensated: entry.get("latencyCompensated").is_some_and(truthy),
            arrival_ms: timing.peak_ms - offset,
            onset_ms: timing.onset_ms - offset,
            level_offset_db: entry.get("levelOffsetDb").and_then(Value::as_f64).unwrap_or(0.0),
            timing,
            polarity,
            chain,
            chain_flips,
            ir,
            fs,
            freqs,
            spectrum,
            calibration_magnitude_only: calibration.filter(|c| !c.has_phase()).cloned(),
            rt,
            dynamic_range_db,
            ir_snr,
        })
    }

    fn magnitude(&self, grid: &[f64], fraction: f64) -> Vec<f64> {
        self.calibrate(grid, smoothed_db(&self.freqs, &self.spectrum, grid, fraction))
    }

    fn variable_magnitude(&self, grid: &[f64], fraction: f64, transition_hz: f64) -> Vec<f64> {
        self.calibrate(grid, variable_smoothing_db(&self.freqs, &self.spectrum, grid, fraction, transition_hz, 3.0))
    }

    fn gated(&self, grid: &[f64]) -> (Vec<f64>, f64) {
        let (magnitude, valid_above) = gated_response_db(&self.ir, self.fs, self.timing.peak_index, grid, 6.0, 5.0);
        (self.calibrate(grid, magnitude), valid_above)
    }

    /// Magnitude-only correction, for files without phase (with phase, the IR itself was corrected).
    fn calibrate(&self, grid: &[f64], magnitude: Vec<f64>) -> Vec<f64> {
        match &self.calibration_magnitude_only {
            Some(cal) => cal.apply(grid, &magnitude),
            None => magnitude,
        }
    }

    /// Octave-band levels (dB) used to decide which RT60 bands this speaker can speak for.
    fn band_levels(&self) -> Vec<(String, f64)> {
        let centers: Vec<f64> = OCTAVE_BANDS.iter().map(|&c| c as f64).collect();
        let levels = smoothed_db(&self.freqs, &self.spectrum, &centers, 1.0);
        OCTAVE_BANDS.iter().map(|c| c.to_string()).zip(levels).collect()
    }
}

/// The peak-to-noise of an IR deconvolved here from a sweep's recording, over the sweep's band (a measurement sends
/// the recording, not the figure); None for an impulse response given as is, whose noise was trimmed or is unknown.
fn recorded_ir_snr(entry: &Value, ir: &[f64], fs: u32, timing: &Arrival) -> Result<Option<IrSnr>> {
    let recorded = ["irPath", "ir"].iter().all(|k| entry.get(*k).is_none())
        && ["recordingPath", "recording"].iter().any(|k| entry.get(*k).is_some());
    if !recorded {
        return Ok(None);
    }
    let sweep = SweepSpec::from_config(entry.get("sweep").filter(|s| !s.is_null()), fs)?;
    let onset_index = (timing.onset_ms / 1000.0 * fs as f64).round() as usize;
    Ok(Some(ir_snr(ir, fs, timing.peak_index, onset_index, sweep.f1, sweep.f2)))
}

/// True when what the capture recorded about the signal chain inverts the measured sign: the stimulus
/// strip's O and, when the mic was tapped after it, the mic channel's. Two flips cancel.
fn chain_flips(chain: &Value) -> bool {
    let on = |key: &str| chain.get(key).and_then(Value::as_str) == Some("ON");
    on("stimulusInvert") != on("micInvert")
}

/// What the captures say about the test channel's polarity switch, for the note that explains the sign.
fn chain_note(captures: &[&Capture]) -> String {
    let recorded = captures.iter().map(|c| &c.chain).find(|c| truthy(c));
    match recorded.and_then(|c| c.get("stimulusInvert")).and_then(Value::as_str) {
        Some("ON") => "the test channel's \u{d8} (recorded ON during the sweep, already taken back out here)".into(),
        Some(value) => format!("the test channel's \u{d8} (recorded {value} during the sweep)"),
        None => "the test channel's \u{d8} (not recorded with these captures)".into(),
    }
}

/// One speaker's polarity over the positions it was measured at: the sign its primary position reads,
/// how many positions read inverted, and a confidence that falls both with a muddy direct sound and
/// with positions that disagree. In a reverberant room the second is what makes the verdict worthless.
fn speaker_polarity(captures: &[&Capture], primary: &Capture) -> Value {
    let sign = primary.polarity.sign;
    let n = captures.len();
    let inverted = captures.iter().filter(|c| c.polarity.sign == "inverted").count();
    let agreeing = captures.iter().filter(|c| c.polarity.sign == sign).count();
    let clarity = stats::mean(&captures.iter().map(|c| c.polarity.confidence).collect::<Vec<_>>());
    json!({
        "sign": sign,
        "confidence": round(clarity * agreeing as f64 / n as f64, 2),
        "positions": format!("{inverted} of {n} inverted"),
        "chainCorrected": primary.chain_flips,
        "measuredSign": primary.timing.polarity.sign,
    })
}

/// The nulls and extrema without the dips deeper than the captures' band can show (capture_quality.rs), and those
/// dips (freq, depth) by frequency. Unchanged when no capture carries the figure.
fn without_hidden_dips(nulls: Vec<Value>, extrema: Vec<Extremum>, limits: Option<&DipLimits>) -> (Vec<Value>, Vec<Extremum>, Vec<(f64, f64)>) {
    let Some(limits) = limits else { return (nulls, extrema, vec![]) };
    let mut hidden: Vec<(f64, f64)> = vec![];
    let (nulls, hidden_nulls): (Vec<Value>, Vec<Value>) = nulls.into_iter().partition(|n| !limits.hides(num(n, "freqHz"), num(n, "depthDb")));
    hidden.extend(hidden_nulls.iter().map(|n| (num(n, "freqHz"), num(n, "depthDb"))));
    let (extrema, hidden_dips): (Vec<Extremum>, Vec<Extremum>) =
        extrema.into_iter().partition(|e| e.kind != "dip" || !limits.hides(e.freq_hz, -e.gain_db));
    hidden.extend(hidden_dips.iter().map(|e| (e.freq_hz, -e.gain_db)));
    hidden.sort_by(|a, b| a.0.total_cmp(&b.0));
    hidden.dedup_by(|a, b| a.0 == b.0);
    (nulls, extrema, hidden)
}

fn dynamic_range(ir: &[f64]) -> f64 {
    let tail = &ir[ir.len() - (ir.len() / 10).max(1)..];
    let noise = stats::mean(&tail.iter().map(|v| v * v).collect::<Vec<_>>());
    let peak = ir.iter().map(|v| v * v).fold(f64::NEG_INFINITY, f64::max);
    power_to_db(peak) - power_to_db(noise)
}

/// One speaker's results (the JSON) plus what the later steps need and the Python kept under "_" keys.
struct SpeakerResult {
    json: Map<String, Value>,
    extrema: Vec<Extremum>,
    coupling: Option<Vec<f64>>,
    /// Dips deeper than the captures can show (freq, depth), left out of the nulls and the extrema.
    hidden_dips: Vec<(f64, f64)>,
    dip_limits: Option<DipLimits>,
}

impl SpeakerResult {
    fn get(&self, key: &str) -> &Value {
        self.json.get(key).unwrap_or(&Value::Null)
    }

    fn role(&self) -> &str {
        self.json.get("role").and_then(Value::as_str).unwrap_or("")
    }

    fn name(&self) -> String {
        match self.get("name") {
            Value::String(s) => s.clone(),
            other => py_str(other),
        }
    }

    fn push_problem(&mut self, value: Value) {
        if let Some(Value::Array(list)) = self.json.get_mut("problems") {
            list.push(value);
        }
    }

    fn suggestion(&mut self, key: &str, value: Value) {
        if let Some(Value::Object(s)) = self.json.get_mut("suggestions") {
            s.insert(key.to_string(), value);
        }
    }
}

/// str() of a JSON-loaded Python value.
fn py_str(v: &Value) -> String {
    match v {
        Value::Null => "None".into(),
        Value::Bool(b) => if *b { "True" } else { "False" }.into(),
        Value::Number(n) if n.is_f64() => py::repr(n.as_f64().unwrap()),
        Value::Number(n) => n.to_string(),
        Value::String(s) => s.clone(),
        other => other.to_string(),
    }
}

type Results = Vec<(String, SpeakerResult)>;

fn result<'a>(results: &'a Results, sid: &str) -> &'a SpeakerResult {
    &results.iter().find(|(id, _)| id == sid).expect("speaker result").1
}

fn result_mut<'a>(results: &'a mut Results, sid: &str) -> &'a mut SpeakerResult {
    &mut results.iter_mut().find(|(id, _)| id == sid).expect("speaker result").1
}

pub struct Analysis {
    room: Value,
    dims: Value,
    model: Option<RoomModel>,
    modes: Option<Modes>,
    predicted: Vec<Value>,
    options: Map<String, Value>,
    fraction: f64,
    calibration: Option<Calibration>,
    speakers: Map<String, Value>,
    mics: Map<String, Value>,
    captures: Vec<Capture>,
    fs: u32,
    grid: Vec<f64>,
    problems: Vec<Value>,
    placement: Vec<Value>,
}

impl Analysis {
    pub fn new(manifest: &Value) -> Result<Self> {
        if !manifest.get("captures").is_some_and(truthy) {
            return user_error("manifest.captures is empty: measure at least one speaker first");
        }
        let room = manifest.get("room").filter(|r| truthy(r)).cloned().unwrap_or(json!({}));
        let model = RoomModel::from_room(&room)?;
        let mut options = default_options();
        if let Some(given) = manifest.get("options").filter(|o| truthy(o)).and_then(Value::as_object) {
            for (k, v) in given.iter().filter(|(_, v)| !v.is_null()) {
                options.insert(k.clone(), v.clone());
            }
        }
        let smoothing = match &options["smoothing"] {
            Value::String(s) => s.clone(),
            other => other.to_string(),
        };
        let fraction = smoothing_fraction(&smoothing)? as f64;
        let calibration_file = manifest.get("micCalibrationFile").and_then(Value::as_str);
        let calibration = load_calibration(calibration_file, manifest.get("micCalibration"))?;
        let by_id = |key: &str| -> Map<String, Value> {
            crate::value::list(&room, key).iter().map(|item| (id_key(item.get("id").unwrap_or(&Value::Null)), item.clone())).collect()
        };
        let speakers = by_id("speakers");
        let mics = by_id("micPositions");
        let min_freq = crate::value::number(&options["minFreq"]).unwrap_or(20.0);
        let max_freq = crate::value::number(&options["maxFreq"]).unwrap_or(20000.0);
        let mut analysis = Self {
            dims: room.get("dimensions").cloned().unwrap_or(Value::Null),
            room,
            model,
            modes: None,
            predicted: vec![],
            options,
            fraction,
            calibration,
            speakers,
            mics,
            captures: vec![],
            fs: 0,
            grid: log_grid(min_freq, max_freq, 24),
            problems: vec![],
            placement: vec![],
        };
        analysis.load_captures(manifest["captures"].as_array().map_or(&[][..], Vec::as_slice))?;
        analysis.fs = analysis.captures[0].fs;
        Ok(analysis)
    }

    fn load_captures(&mut self, entries: &[Value]) -> Result<()> {
        for entry in entries {
            let speaker_id = id_key(entry.get("speakerId").unwrap_or(&Value::Null));
            let mic_id = id_key(entry.get("micPositionId").unwrap_or(&Value::Null));
            if !self.speakers.contains_key(&speaker_id) {
                self.speakers.insert(speaker_id.clone(), json!({"id": speaker_id, "name": speaker_id, "role": "other"}));
            }
            if !self.mics.contains_key(&mic_id) {
                self.mics.insert(mic_id.clone(), json!({"id": mic_id, "name": mic_id, "position": null}));
            }
            cancelled()?;
            log(format!("analyse: {speaker_id} @ {mic_id}"));
            let capture = Capture::new(entry, &self.speakers[&speaker_id], self.calibration.as_ref())?;
            self.captures.push(capture);
        }
        Ok(())
    }

    fn speaker(&self, sid: &str) -> &Value {
        &self.speakers[sid]
    }

    fn mic_position(&self, mic_id: &str) -> Option<&Value> {
        position(self.mics.get(mic_id))
    }

    // ---------- room ----------

    fn primary_mic_id(&self) -> String {
        let measured = |id: &str| self.captures.iter().any(|c| c.mic_id == id);
        let room_mics = crate::value::list(&self.room, "micPositions");
        let id_of = |m: &Value| id_key(m.get("id").unwrap_or(&Value::Null));
        if let Some(mic) = room_mics.iter().find(|m| m.get("primary").is_some_and(truthy) && measured(&id_of(m))) {
            return id_of(mic);
        }
        if let Some(mic) = room_mics.iter().find(|m| measured(&id_of(m))) {
            return id_of(mic);
        }
        self.captures[0].mic_id.clone()
    }

    /// RT60 per band, median over the captures, each capture speaking only for bands within 20 dB of its
    /// loudest band.
    fn room_rt60(&self) -> BandRt60 {
        let mut results: Vec<BandRt60> = self
            .captures
            .iter()
            .map(|capture| {
                let levels = capture.band_levels();
                let loudest = levels.iter().map(|(_, l)| *l).fold(f64::NEG_INFINITY, f64::max);
                let level = |b: &str| levels.iter().find(|(k, _)| k == b).map_or(-999.0, |(_, l)| *l);
                let bands = capture.rt.bands.iter().filter(|(b, _)| level(b) > loudest - 20.0).cloned().collect();
                BandRt60 { bands, broadband: capture.rt.broadband }
            })
            .collect();
        let all_bands: Vec<String> =
            OCTAVE_BANDS.iter().map(|b| b.to_string()).filter(|b| results.iter().any(|r| r.band(b).is_some())).collect();
        for r in &mut results {
            for b in &all_bands {
                if r.band(b).is_none() {
                    r.bands.push((b.clone(), DecayMetrics::default()));
                }
            }
        }
        combine_rt60(&results)
    }

    fn transition_hz(&self, rt60: &BandRt60) -> f64 {
        if let Some(t) = self.options.get("transitionHz").filter(|t| truthy(t)).and_then(crate::value::number) {
            return t;
        }
        match (&self.model, mid_rt60(rt60).filter(|m| *m != 0.0)) {
            (Some(model), Some(mid)) => (2000.0 * (mid / model.volume).sqrt()).clamp(60.0, 500.0),
            _ => 300.0,
        }
    }

    fn speaker_captures(&self, sid: &str) -> Vec<usize> {
        (0..self.captures.len()).filter(|&i| self.captures[i].speaker_id == sid).collect()
    }

    /// Where a speaker is judged: the position it serves (a monitor's performer spot) when measured there.
    fn reference_mic_id(&self, sid: &str, primary_id: &str) -> String {
        let captures = self.speaker_captures(sid);
        let measured = |id: &str| captures.iter().any(|&i| self.captures[i].mic_id == id);
        if let Some(Value::String(served)) = self.speaker(sid).get("servesPositionId") {
            if measured(served) {
                return served.clone();
            }
        }
        if measured(primary_id) { primary_id.to_string() } else { self.captures[captures[0]].mic_id.clone() }
    }

    fn mode_coupling(&self, speaker: &Value, mic_id: &str) -> Result<Option<Vec<f64>>> {
        let (Some(modes), Some(speaker_pos), Some(mic_pos)) = (&self.modes, position(Some(speaker)), self.mic_position(mic_id)) else {
            return Ok(None);
        };
        if modes.is_empty() {
            return Ok(None);
        }
        let (a, b) = (modes.relative(vec(speaker_pos)?), modes.relative(vec(mic_pos)?));
        Ok(Some(a.iter().zip(&b).map(|(x, y)| x * y).collect()))
    }

    fn ref_band(speaker: &Value) -> (f64, f64) {
        if text(speaker, "role") == "sub" { SUB_REF_BAND } else { MAIN_REF_BAND }
    }

    // ---------- per speaker ----------

    fn analyse_speaker(&self, sid: &str, captures: &[usize], transition: f64, reference_id: &str) -> Result<SpeakerResult> {
        let speaker = self.speaker(sid);
        let grid = &self.grid;
        let is_sub = text(speaker, "role") == "sub";
        let mut curves: Vec<(String, Vec<f64>)> = vec![];
        let mut fine: Vec<(String, Vec<f64>)> = vec![];
        for &i in captures {
            let c = &self.captures[i];
            insert_ordered(&mut curves, &c.mic_id, c.variable_magnitude(grid, self.fraction, transition));
            insert_ordered(&mut fine, &c.mic_id, c.magnitude(grid, 24.0));
        }
        let values = |list: &[(String, Vec<f64>)]| list.iter().map(|(_, v)| v.clone()).collect::<Vec<_>>();
        let average = power_average_db(&values(&curves));
        let average_fine = power_average_db(&values(&fine));
        let level_offset = stats::mean(&captures.iter().map(|&i| self.captures[i].level_offset_db).collect::<Vec<_>>());
        let gated_curves: Vec<(Vec<f64>, f64)> = captures.iter().map(|&i| self.captures[i].gated(grid)).collect();
        let gated = power_average_db(&gated_curves.iter().map(|g| g.0.clone()).collect::<Vec<_>>());
        let primary = captures.iter().copied().find(|&i| self.captures[i].mic_id == reference_id).unwrap_or(captures[0]);
        let primary_capture = &self.captures[primary];
        let coupling = self.mode_coupling(speaker, &primary_capture.mic_id)?;
        let level_band = if is_sub { SUB_REF_BAND } else { LEVEL_BAND };
        let ref_band = Self::ref_band(speaker);
        let ref_level = band_mean_db(grid, &average, ref_band.0, ref_band.1);
        let passband = find_passband(grid, &average, ref_band, ref_level, 10.0);

        let mut positions = Map::new();
        for &i in captures {
            let c = &self.captures[i];
            let curve = &curves.iter().find(|(m, _)| *m == c.mic_id).unwrap().1;
            let mut entry = Map::new();
            entry.insert("arrivalMs".into(), rounded(c.arrival_ms, 3));
            entry.insert("onsetMs".into(), rounded(c.onset_ms, 3));
            entry.insert("polarity".into(), c.polarity.to_json());
            entry.insert("levelDb".into(), rounded(band_mean_db(grid, curve, level_band.0, level_band.1) - c.level_offset_db, 2));
            entry.insert("synchronized".into(), json!(c.synchronized));
            entry.insert("dynamicRangeDb".into(), rounded(c.dynamic_range_db, 1));
            if let Some(snr) = &c.ir_snr {
                entry.insert("irSnrDb".into(), snr.to_json());
            }
            entry.insert("magnitudeDb".into(), r2(curve, 2));
            if let (Some(sp), Some(mp)) = (position(Some(speaker)), self.mic_position(&c.mic_id)) {
                entry.insert("distanceM".into(), rounded(distance(sp, mp)?, 2));
            }
            if c.latency_compensated {
                entry.insert("measuredDistanceM".into(), rounded(c.arrival_ms / 1000.0 * SPEED_OF_SOUND, 2));
            }
            positions.insert(c.mic_id.clone(), Value::Object(entry));
        }

        let mic_pos = match self.mic_position(&primary_capture.mic_id) {
            Some(p) => Some(vec(p)?),
            None => None,
        };
        let reflections = if is_sub {
            vec![]
        } else {
            early_reflections(&primary_capture.ir, primary_capture.fs as f64, primary_capture.timing.peak_index, Some(speaker), mic_pos, self.model.as_ref(), 8)?
        };
        let sbir = match (position(Some(speaker)), &self.model) {
            (Some(sp), Some(model)) => speaker_sbir(vec(sp)?, model, grid, &average_fine, passband),
            _ => vec![],
        };
        let nulls = find_nulls(grid, &average_fine, &values(&fine), transition, passband);
        let extrema = find_extrema(grid, &average_fine, passband.0.max(grid[0]), passband.1.min(transition), 3.0, 4.0);
        let dip_limits = DipLimits::of(captures.iter().map(|&i| self.captures[i].ir_snr.as_ref()));
        let (nulls, extrema, hidden_dips) = without_hidden_dips(nulls, extrema, dip_limits.as_ref());
        let mut protected: Vec<f64> = nulls.iter().map(|n| num(n, "freqHz")).collect();
        // Not boosted either: what the capture can't show, the EQ can't fill.
        protected.extend(hidden_dips.iter().map(|(f, _)| *f));
        protected.extend(sbir.iter().filter(|s| s.get("dipFound").is_some_and(truthy) && s.get("measuredDipHz").is_some_and(truthy)).map(|s| num(s, "measuredDipHz")));
        let peq = design_peq(grid, &average, transition, &protected, &PeqOptions::from_json(&Value::Object(self.options.clone())), ref_band, self.fs as f64);
        let peq_bands: Vec<Value> = peq
            .bands
            .iter()
            .map(|(band, reason)| {
                let mut reason = reason.clone();
                let mode = if band.freq_hz <= transition { nearest_mode(band.freq_hz, &self.predicted, 1.0 / 12.0, coupling.as_deref()) } else { None };
                if let Some(mode) = mode.filter(|_| band.gain_db < 0.0) {
                    reason.text += &format!(" ({}, {:.0} Hz)", text(&mode, "label"), num(&mode, "freqHz"));
                    let plain = std::mem::take(&mut reason.said);
                    reason.said = json!({"key": "measure.band.withMode", "params": {"reason": plain, "mode": text(&mode, "label"), "modeFreq": num(&mode, "freqHz").round()}});
                }
                // Beside the Python's dict: the reason as the app says it.
                let mut json = band_json(band, &reason);
                json["reasonText"] = reason.said;
                json
            })
            .collect();

        let spread = if captures.len() > 1 {
            let rows = values(&fine);
            r2(&(0..grid.len()).map(|k| stats::std(&rows.iter().map(|r| r[k]).collect::<Vec<_>>())).collect::<Vec<_>>(), 2)
        } else {
            Value::Null
        };
        let name = match speaker.get("name") {
            Some(n) => n.clone(),
            None => speaker.get("id").cloned().unwrap_or(Value::Null),
        };
        let rounded_nulls: Vec<Value> = nulls.iter().map(round_null).collect();
        let peaks_and_dips: Vec<Value> = extrema
            .iter()
            .map(|e| {
                let mut item = e.to_json();
                item["freqHz"] = rounded(e.freq_hz, 1);
                item["gainDb"] = rounded(e.gain_db, 1);
                item["q"] = rounded(e.q, 1);
                item["nearestMode"] = nearest_mode(e.freq_hz, &self.predicted, 1.0 / 6.0, coupling.as_deref()).unwrap_or(Value::Null);
                item
            })
            .collect();
        let json = json!({
            "name": name,
            "role": speaker.get("role").cloned().unwrap_or(Value::Null),
            "group": group_of(speaker),
            "profileId": speaker.get("profileId").cloned().unwrap_or(Value::Null),
            "positions": positions,
            "primaryMicPositionId": primary_capture.mic_id,
            "average": {"freqs": r2(grid, 2), "magnitudeDb": r2(&average, 2), "fineMagnitudeDb": r2(&average_fine, 2),
                        "spreadDb": spread, "gatedMagnitudeDb": r2(&gated, 2), "gatedValidAboveHz": rounded(gated_curves[0].1, 0)},
            "eq": {"targetDb": r2(&peq.target_db, 2), "predictedDb": r2(&peq.predicted_db, 2),
                   "passbandHz": r2(&[peq.passband.0, peq.passband.1], 1), "rmsErrorBeforeDb": rounded(peq.rms_error_before_db, 2),
                   "rmsErrorAfterDb": rounded(peq.rms_error_after_db, 2)},
            "levelDb": rounded(band_mean_db(grid, &average, level_band.0, level_band.1) - level_offset, 2),
            "refLevelDb": rounded(ref_level, 2),
            "arrivalMs": rounded(primary_capture.arrival_ms, 3),
            "onsetMs": rounded(primary_capture.onset_ms, 3),
            "polarity": speaker_polarity(&captures.iter().map(|&i| &self.captures[i]).collect::<Vec<_>>(), primary_capture),
            "relativePolarity": Value::Null,
            "earlyReflections": reflections,
            "sbir": sbir,
            "nulls": rounded_nulls,
            "peaksAndDips": peaks_and_dips,
            "problems": [],
            "suggestions": {"peq": peq_bands, "delayMs": 0.0, "invertPolarity": false, "gainDb": 0.0},
        });
        Ok(SpeakerResult { json: json.as_object().unwrap().clone(), extrema, coupling, hidden_dips, dip_limits })
    }

    // ---------- cross-speaker ----------

    /// Delays per system: the main system at the primary position (with sub alignment), and every other
    /// group of speakers (e.g. stage monitors) at the position it serves.
    fn alignment(&mut self, results: &mut Results, primary_id: &str) -> Result<Value> {
        let mut systems: Vec<(String, Vec<String>)> = vec![];
        for (sid, _) in results.iter() {
            let at = self.reference_mic_id(sid, primary_id);
            match systems.iter_mut().find(|(m, _)| *m == at) {
                Some((_, members)) => members.push(sid.clone()),
                None => systems.push((at, vec![sid.clone()])),
            }
        }
        let main: Vec<String> = match systems.iter().position(|(m, _)| m == primary_id) {
            Some(i) => systems.remove(i).1,
            None => vec![],
        };
        let (mut delays, reference) = system_delays(results, &main, primary_id);
        let crossover = self.crossover(results, &main, primary_id)?;
        if let Some(c) = &crossover {
            let main_delay = delays.iter().find(|(s, _)| s == text(c, "mainSpeakerId")).map_or(0.0, |(_, d)| *d);
            insert_ordered(&mut delays, text(c, "subSpeakerId"), main_delay + num(c, "subDelayMs"));
        }
        let mut delays = shift_positive(delays);
        let mut others = vec![];
        for (mic_id, members) in &systems {
            let (own, own_reference) = system_delays(results, members, mic_id);
            let own = shift_positive(own);
            for (sid, d) in &own {
                insert_ordered(&mut delays, sid, *d);
            }
            let own_json: Map<String, Value> = own.iter().map(|(s, d)| (s.clone(), json!(round(*d, 2)))).collect();
            others.push(json!({"micPositionId": mic_id, "speakerIds": members, "referenceSpeakerId": own_reference, "delays": own_json}));
        }
        let synchronized = self.captures.iter().all(|c| c.synchronized);
        let latency = self.latency_check(results, primary_id);
        let delays_json: Map<String, Value> = delays.iter().map(|(s, d)| (s.clone(), json!(round(*d, 2)))).collect();
        Ok(json!({"referenceSpeakerId": reference, "micPositionId": primary_id, "delays": delays_json,
                  "crossover": crossover, "otherSystems": others, "reliable": synchronized, "estimatedLatencyMs": latency}))
    }

    /// Arrival minus geometric flight time per speaker: the common part is latency, outliers are suspicious.
    fn latency_check(&mut self, results: &mut Results, primary_id: &str) -> Option<f64> {
        let mut residuals: Vec<(String, f64)> = vec![];
        for (sid, r) in results.iter() {
            let pos = &r.get("positions")[primary_id];
            if r.role() == "sub" || pos.is_null() || pos.get("distanceM").is_none_or(Value::is_null) {
                continue;
            }
            residuals.push((sid.clone(), num(pos, "arrivalMs") - 1000.0 * num(pos, "distanceM") / SPEED_OF_SOUND));
        }
        if residuals.is_empty() {
            return None;
        }
        let latency = stats::median(&residuals.iter().map(|(_, r)| *r).collect::<Vec<_>>());
        let count = residuals.len();
        for (sid, residual) in &residuals {
            let off_m = (residual - latency) / 1000.0 * SPEED_OF_SOUND;
            if off_m.abs() > DISTANCE_TOLERANCE_M && count > 1 {
                let r = result_mut(results, sid);
                let message = format!(
                    "{} arrives {:.2} m {} than its position in the room model predicts: check its stored position or any delay \
                     already set on its output.",
                    r.name(),
                    off_m.abs(),
                    if off_m > 0.0 { "later" } else { "earlier" }
                );
                r.push_problem(problem("medium", "distance-mismatch", message));
            }
        }
        let compensated = self.captures.iter().any(|c| c.latency_compensated);
        if compensated && latency.abs() / 1000.0 * SPEED_OF_SOUND > DISTANCE_TOLERANCE_M {
            self.problems.push(problem(
                "low",
                "distance-mismatch",
                format!("Measured arrivals are {latency:.1} ms later than the geometry predicts for all speakers: positions may be off or the output already has delay."),
            ));
        }
        Some(round(latency, 2))
    }

    fn pick_main(results: &Results, members: &[String], exclude: &[String]) -> Option<String> {
        for role in MAIN_PREFERENCE {
            for sid in members {
                if result(results, sid).role() == role && !exclude.contains(sid) {
                    return Some(sid.clone());
                }
            }
        }
        None
    }

    fn crossover(&self, results: &Results, members: &[String], primary_id: &str) -> Result<Option<Value>> {
        let subs: Vec<String> = members.iter().filter(|s| result(results, s).role() == "sub").cloned().collect();
        let Some(sub_id) = subs.first().cloned() else { return Ok(None) };
        let Some(main_id) = Self::pick_main(results, members, &subs) else { return Ok(None) };
        let by_mic = |sid: &str| {
            let mut caps: Vec<(String, usize)> = vec![];
            for i in self.speaker_captures(sid) {
                insert_ordered(&mut caps, &self.captures[i].mic_id, i);
            }
            caps
        };
        let (sub_caps, main_caps) = (by_mic(&sub_id), by_mic(&main_id));
        let cap = |caps: &[(String, usize)], m: &str| caps.iter().find(|(k, _)| k == m).map(|(_, i)| *i);
        let shared: Vec<String> = sub_caps.iter().map(|(m, _)| m.clone()).filter(|m| cap(&main_caps, m).is_some()).collect();
        if shared.is_empty() {
            return Ok(None);
        }
        let floats_of = |sid: &str| -> Vec<f64> {
            result(results, sid).get("average")["fineMagnitudeDb"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap_or(f64::NAN)).collect()
        };
        let (sub_avg, main_avg) = (floats_of(&sub_id), floats_of(&main_id));
        let given = self.options.get("crossoverHz").filter(|v| !v.is_null());
        let estimated = given.is_none();
        let freq = match given {
            Some(v) => crate::value::number(v).unwrap_or(f64::NAN),
            None => xover::estimate_crossover(&self.grid, &sub_avg, &main_avg, 40.0, 250.0).filter(|f| *f != 0.0).unwrap_or(80.0),
        };
        let mut ordered = shared.clone();
        ordered.sort_by_key(|m| m != primary_id);
        let pairs: Vec<(&[f64], &[f64])> = ordered
            .iter()
            .map(|m| (self.captures[cap(&main_caps, m).unwrap()].ir.as_slice(), self.captures[cap(&sub_caps, m).unwrap()].ir.as_slice()))
            .collect();
        let aligned = xover::align(&pairs, self.fs, freq)?;
        let from_profiles = crossover_from_profiles(self.speaker(&main_id), self.speaker(&sub_id));
        let sub_level = band_mean_db(&self.grid, &sub_avg, SUB_REF_BAND.0, SUB_REF_BAND.1);
        let main_level = result(results, &main_id).get("refLevelDb").as_f64().unwrap_or(f64::NAN);
        let reliable = shared.iter().all(|m| self.captures[cap(&main_caps, m).unwrap()].synchronized && self.captures[cap(&sub_caps, m).unwrap()].synchronized);
        let delay = num(&aligned, "subDelayMs");
        let mut message = if delay >= 0.0 { format!("Delay the sub by {delay:.2} ms") } else { format!("Delay the mains by {:.2} ms (the sub is late)", -delay) };
        if aligned["invertSub"] == json!(true) {
            message += " and invert its polarity";
        }
        let gain = num(&aligned, "sumGainDb");
        // Python's max(gain, 0) keeps the first argument on ties (-0.0 stays -0.0).
        let gain = if 0.0 > gain { 0.0 } else { gain };
        message += &format!(": +{gain:.1} dB more summed output around {freq:.0} Hz.");
        if let Some(fp) = &from_profiles {
            let suggested = num(fp, "suggestedHz");
            if (suggested / freq).log2().abs() > 0.25 {
                message += &format!(" The datasheets suggest a crossover near {suggested:.0} Hz ({}).", text(fp, "reason"));
            }
        }
        let mut out = Map::new();
        out.insert("subSpeakerId".into(), json!(sub_id));
        out.insert("mainSpeakerId".into(), json!(main_id));
        out.insert("crossoverHz".into(), json!(round(freq, 1)));
        out.insert("crossoverEstimated".into(), json!(estimated));
        out.insert("fromProfiles".into(), from_profiles.unwrap_or(Value::Null));
        out.insert("micPositionIds".into(), json!(ordered));
        for (k, v) in aligned.as_object().unwrap() {
            out.insert(k.clone(), v.clone());
        }
        out.insert("subGainDb".into(), rounded((main_level - sub_level).clamp(-12.0, 12.0), 1));
        out.insert("reliable".into(), json!(reliable));
        out.insert("message".into(), json!(message));
        Ok(Some(Value::Object(out)))
    }

    fn gain_matching(results: &mut Results) {
        let mut groups: Vec<(String, Vec<String>)> = vec![];
        for (sid, r) in results.iter() {
            let group = r.get("group").as_str().unwrap_or("").to_string();
            let key = if group != "other" { group } else { format!("other:{sid}") };
            match groups.iter_mut().find(|(g, _)| *g == key) {
                Some((_, members)) => members.push(sid.clone()),
                None => groups.push((key, vec![sid.clone()])),
            }
        }
        for (group, members) in groups {
            if group == "subs" || members.len() < 2 {
                continue;
            }
            let level = |r: &SpeakerResult| r.get("levelDb").as_f64().unwrap_or(f64::NAN);
            let quietest = members.iter().map(|s| level(result(results, s))).fold(f64::INFINITY, f64::min);
            for sid in &members {
                let r = result_mut(results, sid);
                let gain = quietest - level(r);
                r.suggestion("gainDb", json!(round(gain, 1)));
                if gain < -1.5 {
                    let message = format!("{} is {:.1} dB louder than the quietest {group} speaker: turn it down {:.1} dB.", r.name(), -gain, -gain);
                    r.push_problem(problem(if gain < -3.0 { "medium" } else { "low" }, "level-mismatch", message));
                }
            }
        }
    }

    /// How this speaker's direct sound compares with the reference speaker's at the positions they share:
    /// which way round and how clearly, position by position. Relative polarity survives a room that
    /// absolute polarity cannot: both speakers meet the same reflections and the same mic.
    fn relative_polarity_of(&self, sid: &str, reference_id: &str) -> Option<Value> {
        let captures = |id: &str| self.speaker_captures(id).into_iter().map(|i| &self.captures[i]).collect::<Vec<_>>();
        let (mine, theirs) = (captures(sid), captures(reference_id));
        let mut correlations: Vec<f64> = vec![];
        for a in &mine {
            let Some(b) = theirs.iter().find(|b| b.mic_id == a.mic_id) else { continue };
            let r = relative_polarity(&a.ir, a.timing.peak_index, &b.ir, b.timing.peak_index, a.fs);
            // A flip one of the two recorded in its own chain is the chain's, not the speaker's.
            correlations.push(if a.chain_flips == b.chain_flips { r } else { -r });
        }
        if correlations.is_empty() {
            return None;
        }
        let n = correlations.len();
        let opposite = correlations.iter().filter(|r| **r < 0.0).count();
        let sign = if opposite * 2 > n { "inverted" } else { "normal" };
        let agreeing = correlations.iter().filter(|r| (**r < 0.0) == (sign == "inverted")).count();
        let clarity = stats::mean(&correlations.iter().map(|r| r.abs()).collect::<Vec<_>>());
        Some(json!({"referenceSpeakerId": reference_id, "sign": sign,
                    "confidence": round(clarity * agreeing as f64 / n as f64, 2),
                    "positions": format!("{opposite} of {n} opposite")}))
    }

    /// Which non-subs are wired the other way round from the rest, from their relative polarity alone.
    /// The bigger camp is taken to be right; two camps of the same size are split by whichever reads
    /// inverted on its own, and if that says nothing either, nobody is asked to flip anything.
    fn miswired_speakers(relatives: &[(String, Value)], reference_id: &str, results: &Results) -> Vec<String> {
        let clear = |want: &str| -> Vec<String> {
            relatives.iter().filter(|(_, r)| text(r, "sign") == want && num(r, "confidence") >= CLEAR_POLARITY).map(|(s, _)| s.clone()).collect()
        };
        let (mut with_reference, opposite) = (clear("normal"), clear("inverted"));
        with_reference.push(reference_id.to_string());
        if opposite.is_empty() {
            return vec![];
        }
        let reads_inverted = |camp: &[String]| camp.iter().filter(|s| text(result(results, s).get("polarity"), "sign") == "inverted").count();
        match opposite.len().cmp(&with_reference.len()) {
            std::cmp::Ordering::Less => opposite,
            std::cmp::Ordering::Greater => with_reference,
            // Same size: the camp whose own sign reads inverted more often is the one that is flipped.
            std::cmp::Ordering::Equal => match reads_inverted(&opposite).cmp(&reads_inverted(&with_reference)) {
                std::cmp::Ordering::Greater => opposite,
                std::cmp::Ordering::Less => with_reference,
                std::cmp::Ordering::Equal => vec![],
            },
        }
    }

    fn polarity_suggestions(&mut self, results: &mut Results, alignment: &Value) {
        let non_subs: Vec<String> = results.iter().filter(|(_, r)| r.role() != "sub").map(|(s, _)| s.clone()).collect();
        let reference_id = Self::pick_main(results, &non_subs, &[]).or_else(|| non_subs.first().cloned());
        if let Some(reference_id) = &reference_id {
            let relatives: Vec<(String, Value)> = non_subs
                .iter()
                .filter(|s| *s != reference_id)
                .filter_map(|sid| self.relative_polarity_of(sid, reference_id).map(|r| (sid.clone(), r)))
                .collect();
            for (sid, rel) in &relatives {
                result_mut(results, sid).json.insert("relativePolarity".into(), rel.clone());
            }
            let reference_name = result(results, reference_id).name();
            for sid in Self::miswired_speakers(&relatives, reference_id, results) {
                let against = relatives.iter().find(|(s, _)| *s == sid).map(|(_, r)| r.clone()).unwrap_or(Value::Null);
                let r = result_mut(results, &sid);
                r.suggestion("invertPolarity", json!(true));
                // The reference itself is flipped when everyone else clearly disagrees with it.
                let against = if truthy(&against) {
                    format!("{reference_name} ({} at the shared positions, confidence {:.2})", text(&against, "positions"), num(&against, "confidence"))
                } else {
                    "the other speakers, which agree with each other".to_string()
                };
                let message = format!("{} is wired in inverted polarity against {against}: flip its polarity (\u{d8}) on the output.", r.name());
                r.push_problem(problem("high", "polarity", message));
            }
        }
        self.absolute_polarity_note(results, &non_subs);
        if let Some(crossover) = alignment.get("crossover").filter(|c| truthy(c)) {
            let sub = result_mut(results, text(crossover, "subSpeakerId"));
            sub.suggestion("invertPolarity", json!(truthy(&crossover["invertSub"])));
            sub.suggestion("gainDb", crossover["subGainDb"].clone());
            let gain = num(crossover, "sumGainDb");
            if gain > 1.0 {
                sub.push_problem(problem(if gain > 3.0 { "high" } else { "medium" }, "crossover", text(crossover, "message").to_string()));
            }
        }
        for (sid, delay) in alignment["delays"].as_object().into_iter().flatten() {
            result_mut(results, sid).suggestion("delayMs", delay.clone());
        }
    }

    /// Every speaker reading inverted says nothing about the speakers: it is the chain or the room.
    /// It is worth a line, never a problem to act on, and it names the parts the analysis cannot see.
    fn absolute_polarity_note(&mut self, results: &Results, non_subs: &[String]) {
        if non_subs.is_empty() || non_subs.iter().any(|s| text(result(results, s).get("polarity"), "sign") != "inverted") {
            return;
        }
        let captures: Vec<&Capture> = non_subs.iter().flat_map(|s| self.speaker_captures(s)).map(|i| &self.captures[i]).collect();
        let inverted = captures.iter().filter(|c| c.polarity.sign == "inverted").count();
        let confidence = stats::mean(&non_subs.iter().map(|s| num(result(results, s).get("polarity"), "confidence")).collect::<Vec<_>>());
        self.problems.push(problem(
            "low",
            "polarity",
            format!(
                "The direct sound reads inverted at {inverted} of {} mic positions (confidence {confidence:.2}). Absolute polarity cannot be told \
                 reliably in a room: check the chain if it matters - the mic cable, {}, the amp and the speaker's own DSP.",
                captures.len(),
                chain_note(&captures)
            ),
        ));
    }

    fn speaker_problems(&self, sid: &str, r: &mut SpeakerResult) {
        let name = r.name();
        let mut found = vec![];
        for null in r.get("nulls").as_array().into_iter().flatten() {
            found.push(problem(
                "high",
                "null",
                format!("Null at {:.0} Hz ({:.0} dB, {}) — do not EQ, move speaker/listener.", num(null, "freqHz"), num(null, "depthDb"), text(null, "reason")),
            ));
        }
        for e in r.extrema.iter().filter(|e| e.kind == "peak" && e.gain_db >= 5.0) {
            let mode = nearest_mode(e.freq_hz, &self.predicted, 1.0 / 6.0, r.coupling.as_deref());
            let label = mode.map(|m| format!(" ({})", text(&m, "label"))).unwrap_or_default();
            found.push(problem("medium", "mode", format!("{name}: +{:.0} dB room resonance at {:.0} Hz{label}.", e.gain_db, e.freq_hz)));
        }
        for s in r.get("sbir").as_array().into_iter().flatten().filter(|s| s.get("dipFound").is_some_and(truthy)) {
            found.push(problem(
                "medium",
                "sbir",
                format!(
                    "{name}: {:.0} dB dip near {:.0} Hz from the {} {:.2} m away (SBIR).",
                    num(s, "dipDb"),
                    num(s, "freqHz"),
                    py_str(s.get("boundary").unwrap_or(&Value::Null)),
                    num(s, "distanceM")
                ),
            ));
        }
        for refl in r.get("earlyReflections").as_array().into_iter().flatten() {
            if num(refl, "levelDb") >= -6.0 && num(refl, "delayMs") <= 15.0 {
                let surface = refl.get("surface").filter(|s| truthy(s));
                let place = surface.map(|s| format!(" from the {}", py_str(s))).unwrap_or_default();
                let at = match refl.get("reflectionPoint").filter(|p| truthy(p)) {
                    Some(p) => format!(" (treat the spot near x={}, y={}, z={} m)", py_str(&p["x"]), py_str(&p["y"]), py_str(&p["z"])),
                    None => String::new(),
                };
                found.push(problem(
                    "medium",
                    "reflection",
                    format!("{name}: strong early reflection{place}, {:.1} ms after the direct sound at {:.0} dB{at}.", num(refl, "delayMs"), num(refl, "levelDb")),
                ));
            }
        }
        let passband_lo = r.get("eq")["passbandHz"][0].as_f64().unwrap_or(f64::NAN);
        found.extend(profile_problems(self.speaker(sid), &name, passband_lo));
        found.extend(Self::shared_output_problems(&self.speakers, &self.mics, sid, &r.json));
        let low_dr: Vec<&String> = r
            .get("positions")
            .as_object()
            .into_iter()
            .flatten()
            .filter(|(_, p)| p.get("dynamicRangeDb").and_then(Value::as_f64).unwrap_or(0.0) < 35.0)
            .map(|(m, _)| m)
            .collect();
        if let Some(text) = r.dip_limits.as_ref().and_then(|limits| hidden_dips_problem(&name, &r.hidden_dips, limits)) {
            found.push(problem("low", "snr", text));
        }
        if !low_dr.is_empty() {
            let list: Vec<&str> = low_dr.iter().map(|m| m.as_str()).collect();
            found.push(problem("low", "snr", format!("{name}: low dynamic range at {}; RT60 and deep dips there are less reliable.", list.join(", "))));
        }
        for p in found {
            r.push_problem(p);
        }
    }

    /// Speakers on one mix get one test signal and one correction: flag when their placement needs different ones.
    pub fn shared_output_problems(speakers: &Map<String, Value>, mics: &Map<String, Value>, sid: &str, r: &Map<String, Value>) -> Vec<Value> {
        let speaker = &speakers[sid];
        let key_of = |s: &Value| s.get("output").filter(|o| truthy(o)).and_then(|o| o.get("key")).cloned().unwrap_or(Value::Null);
        let key = key_of(speaker);
        let others: Vec<&Value> = speakers.values().filter(|s| s.get("id") != speaker.get("id") && key_of(s) == key).collect();
        if !truthy(&key) || others.is_empty() {
            return vec![];
        }
        let label = py_str(&speaker["output"]["label"]);
        let names: Vec<String> = others.iter().map(|s| py_str(s.get("name").unwrap_or(&Value::Null))).collect();
        let name = py_str(r.get("name").unwrap_or(&Value::Null));
        let message = format!("{name} shares {label} with {}: measured together and tuned with one EQ/level.", names.join(", "));
        let primary = r.get("primaryMicPositionId").and_then(Value::as_str).unwrap_or("").to_string();
        let mut reasons = vec![];
        let is_sub = |s: &Value| text(s, "role") == "sub";
        if others.iter().any(|s| is_sub(s) != is_sub(speaker)) {
            reasons.push("a sub and a full-range speaker need different filters and EQ".to_string());
        }
        if let (Some(mic), Some(sp)) = (position(mics.get(&primary)), position(Some(speaker))) {
            for other in others.iter().filter(|o| position(Some(o)).is_some()) {
                let (Ok(a), Ok(b)) = (distance(sp, mic), distance(&other["position"], mic)) else { continue };
                let gap_ms = (a - b).abs() / SPEED_OF_SOUND * 1000.0;
                if gap_ms > 1.0 {
                    reasons.push(format!("{} is {gap_ms:.1} ms closer/further from {primary}, so they need different delays", py_str(other.get("name").unwrap_or(&Value::Null))));
                }
            }
        }
        if reasons.is_empty() {
            return vec![problem("low", "shared-output", message)];
        }
        vec![problem(
            "medium",
            "shared-output",
            format!("{message} But {}: give them separate outputs (buses/matrices) to tune them separately.", reasons.join("; ")),
        )]
    }

    fn placement_advice(&mut self, results: &Results, primary_id: &str, crossover: &Value, rt60_low: f64) -> Result<(Value, Value)> {
        let mic = self.mics.get(primary_id).cloned();
        let seated = position(mic.as_ref()).is_some();
        if let (Some(model), true, Some(mic)) = (&self.model, seated, &mic) {
            self.placement.extend(listener_checks(mic, model, self.modes.as_ref())?);
        }
        let mut triangles: Vec<Value> = vec![];
        for (left, right, at, is_mains) in self.stereo_pairs(results, primary_id) {
            if let (true, Some(model)) = (is_mains, &self.model) {
                self.placement.extend(symmetry_checks(&left, &right, model)?);
            }
            if position(Some(&at)).is_some() {
                let (advice, triangle) = stereo_triangle(&left, &right, &at)?;
                self.placement.extend(advice);
                triangles.push(triangle.unwrap_or(Value::Null));
            }
        }
        let low_limit = if truthy(crossover) { crossover["crossoverHz"].as_f64() } else { None };
        for (sid, r) in results {
            let speaker = self.speaker(sid).clone();
            let target = self.mics.get(&self.reference_mic_id(sid, primary_id)).cloned();
            if let Some(target) = target.filter(|t| position(Some(t)).is_some()) {
                self.placement.extend(aim_check(&speaker, &target));
            }
            let nulls = r.get("nulls").as_array().cloned().unwrap_or_default();
            if r.role() != "sub" {
                let sbir = r.get("sbir").as_array().cloned().unwrap_or_default();
                self.placement.extend(sbir_moves(&speaker, &sbir, low_limit));
            } else if !nulls.is_empty() {
                let freqs: Vec<String> = nulls.iter().map(|n| (num(n, "freqHz") as i64).to_string()).collect();
                self.placement.push(json!({"speakerId": sid, "priority": "high", "message": format!(
                    "{} has nulls at {} Hz at the listening position: try the sub at other spots (put the sub at the listening \
                     position, play pink noise and walk the room to find where bass is smoothest — the 'sub crawl').",
                    r.name(), freqs.join(", "))}));
            }
        }
        let searches = if self.model.is_some() && seated { self.position_searches(results, primary_id, rt60_low)? } else { json!({}) };
        Ok((triangles.into_iter().next().unwrap_or(Value::Null), searches))
    }

    fn by_role(results: &Results, role: &str) -> Option<String> {
        results.iter().find(|(_, r)| r.role() == role).map(|(s, _)| s.clone())
    }

    /// (left, right, listening position, is the mains pair): the mains, plus any other two-speaker group
    /// (e.g. nearfields).
    fn stereo_pairs(&self, results: &Results, primary_id: &str) -> Vec<(Value, Value, Value, bool)> {
        let mut pairs = vec![];
        if let (Some(left), Some(right)) = (Self::by_role(results, "main-left"), Self::by_role(results, "main-right")) {
            let at = self.mics.get(primary_id).cloned().unwrap_or(json!({}));
            pairs.push((self.speaker(&left).clone(), self.speaker(&right).clone(), at, true));
        }
        let mut groups: Vec<(String, Vec<Value>)> = vec![];
        for (sid, r) in results {
            let speaker = self.speaker(sid);
            if !["sub", "main-left", "main-right"].contains(&r.role()) && position(Some(speaker)).is_some() {
                let group = r.get("group").as_str().unwrap_or("").to_string();
                match groups.iter_mut().find(|(g, _)| *g == group) {
                    Some((_, members)) => members.push(speaker.clone()),
                    None => groups.push((group, vec![speaker.clone()])),
                }
            }
        }
        for (_, mut members) in groups {
            let x = |s: &Value| s["position"].get("x").and_then(crate::value::number).unwrap_or(f64::NAN);
            if members.len() == 2 && (x(&members[0]) - x(&members[1])).abs() > 0.4 {
                members.sort_by(|a, b| x(a).partial_cmp(&x(b)).unwrap_or(std::cmp::Ordering::Equal));
                let a_id = id_key(members[0].get("id").unwrap_or(&Value::Null));
                let at = self.mics.get(&self.reference_mic_id(&a_id, primary_id)).cloned().unwrap_or(json!({}));
                pairs.push((members[0].clone(), members[1].clone(), at, false));
            }
        }
        pairs.into_iter().filter(|(l, r, _, _)| position(Some(l)).is_some() && position(Some(r)).is_some()).collect()
    }

    /// Model-predicted seat and sub positions with smoother bass (low-frequency modal sum).
    fn position_searches(&mut self, results: &Results, primary_id: &str, rt60_low: f64) -> Result<Value> {
        let (Some(model), Some(modes)) = (&self.model, &self.modes) else { return Ok(json!({})) };
        if modes.is_empty() {
            return Ok(json!({}));
        }
        let mut out = Map::new();
        let placed = |s: &String| position(Some(self.speaker(s))).is_some();
        let subs: Vec<String> = results.iter().filter(|(s, r)| r.role() == "sub" && placed(s)).map(|(s, _)| s.clone()).collect();
        let mains: Vec<String> = results
            .iter()
            .filter(|(s, r)| r.role() != "sub" && self.reference_mic_id(s, primary_id) == primary_id && placed(s))
            .map(|(s, _)| s.clone())
            .collect();
        let sources: Vec<Vec3> = (if subs.is_empty() { &mains } else { &subs }).iter().map(|s| vec(&self.speaker(s)["position"])).collect::<Result<_>>()?;
        let mut advice_all = vec![];
        if !sources.is_empty() {
            let (seat, advice) = seat_search(model, modes, &sources, &self.mics[primary_id], rt60_low)?;
            out.insert("seat".into(), seat.unwrap_or(Value::Null));
            advice_all.extend(advice);
        }
        for sid in &subs {
            let mut seats = vec![];
            for i in self.speaker_captures(sid) {
                if let Some(p) = self.mic_position(&self.captures[i].mic_id) {
                    seats.push(vec(p)?);
                }
            }
            let (found, advice) = sub_search(model, modes, self.speaker(sid), &seats, rt60_low)?;
            out.insert(format!("sub:{sid}"), found.unwrap_or(Value::Null));
            advice_all.extend(advice);
        }
        self.placement.extend(advice_all);
        Ok(Value::Object(out.into_iter().filter(|(_, v)| truthy(v)).collect()))
    }

    // ---------- run ----------

    pub fn run(mut self) -> Result<Value> {
        let primary_id = self.primary_mic_id();
        let rt60 = self.room_rt60();
        let transition = self.transition_hz(&rt60);
        if let Some(model) = &self.model {
            let limit = if model.box_dimensions.is_some() { 300.0 } else { GRID_MODES_MAX_HZ.min(transition.max(150.0)) };
            self.modes = Some(predict_modes(model, limit)?);
        }
        self.predicted = self.modes.as_ref().map(|m| m.listing(None)).unwrap_or_default();
        let room_volume = self.model.as_ref().map(|m| m.volume);
        let (rt_problems, rt_target) = assess_rt60(&rt60, room_volume);
        self.problems.extend(rt_problems);
        let model_rt60 = self.model.as_ref().map(eyring_rt60);
        if let Some(note) = model_rt60.as_ref().and_then(|m| m.get("note")).filter(|n| truthy(n)) {
            self.problems.push(problem("low", "model", py_str(note)));
        }

        let mut speaker_ids: Vec<String> = vec![];
        for c in &self.captures {
            if !speaker_ids.contains(&c.speaker_id) {
                speaker_ids.push(c.speaker_id.clone());
            }
        }
        let mut results: Results = vec![];
        for sid in &speaker_ids {
            cancelled()?;
            let reference = self.reference_mic_id(sid, &primary_id);
            results.push((sid.clone(), self.analyse_speaker(sid, &self.speaker_captures(sid), transition, &reference)?));
        }
        let per_speaker: Vec<(String, Vec<Extremum>)> = results.iter().map(|(s, r)| (s.clone(), r.extrema.clone())).collect();
        let measured_modes = merge_room_modes(&per_speaker, &self.predicted);
        let alignment = self.alignment(&mut results, &primary_id)?;
        Self::gain_matching(&mut results);
        self.polarity_suggestions(&mut results, &alignment);
        for (sid, r) in results.iter_mut() {
            self.speaker_problems(sid, r);
        }
        let rt60_low = rt60
            .band("125")
            .and_then(|m| m.rt60)
            .map(|v| round(v, 3))
            .filter(|v| *v != 0.0)
            .or_else(|| mid_rt60(&rt60).filter(|v| *v != 0.0))
            .unwrap_or(0.4);
        let (triangle, searches) = self.placement_advice(&results, &primary_id, &alignment["crossover"], rt60_low)?;
        if alignment["reliable"] != json!(true) {
            self.problems.push(problem(
                "medium",
                "timing",
                "Some captures were unsynchronized (different input/output devices): delays and crossover alignment are unreliable.".into(),
            ));
        }
        let room = self.room_summary(&rt60, transition, rt_target, room_volume, model_rt60, searches, measured_modes, triangle);
        let all_problems: Vec<Value> = self.problems.iter().cloned().chain(results.iter().flat_map(|(_, r)| r.get("problems").as_array().cloned().unwrap_or_default())).collect();
        let order = |v: &Value, key: &str| match text(v, key) {
            "high" => 0,
            "medium" => 1,
            _ => 2,
        };
        let mut placement = self.placement.clone();
        placement.sort_by_key(|p| order(p, "priority"));
        let mut problems = all_problems.clone();
        problems.sort_by_key(|p| order(p, "severity"));
        let calibration = calibration_report(self.calibration.as_ref());
        let speakers: Map<String, Value> = results.iter().map(|(s, r)| (s.clone(), Value::Object(r.json.clone()))).collect();
        let summary = summarize(&room, &speakers, &alignment, &placement, &all_problems, &calibration);
        Ok(json!({
            "version": 1,
            "createdAt": utc_now_iso(),
            "sampleRate": self.fs,
            "smoothing": self.options["smoothing"],
            "options": self.options,
            "calibration": calibration,
            "primaryMicPositionId": primary_id,
            "room": room,
            "speakers": speakers,
            "alignment": alignment,
            "placement": placement,
            "problems": problems,
            "summary": summary,
        }))
    }

    #[allow(clippy::too_many_arguments)]
    fn room_summary(&self, rt60: &BandRt60, transition: f64, rt_target: Option<f64>, volume: Option<f64>, model_rt60: Option<Value>, searches: Value, measured_modes: Vec<Value>, triangle: Value) -> Value {
        let predicted_modes: Vec<Value> = self
            .predicted
            .iter()
            .filter(|m| num(m, "freqHz") <= transition.max(120.0))
            .map(|m| {
                let mut m = m.clone();
                m["freqHz"] = json!(round(num(&m, "freqHz"), 1));
                m
            })
            .collect();
        let opt = |v: Option<f64>, digits: i32| v.map_or(Value::Null, |v| rounded(v, digits));
        let bands: Map<String, Value> = rt60.bands.iter().map(|(b, m)| (b.clone(), opt(m.rt60, 3))).collect();
        let details: Map<String, Value> = rt60
            .bands
            .iter()
            .map(|(b, m)| (b.clone(), json!({"edt": opt(m.edt, 3), "t20": opt(m.t20, 3), "t30": opt(m.t30, 3), "rt60": opt(m.rt60, 3)})))
            .collect();
        json!({
            "name": self.room.get("name").cloned().unwrap_or(Value::Null),
            "dimensions": self.dims,
            "model": self.model.as_ref().map(RoomModel::summary),
            "volumeM3": opt(volume, 1),
            "transitionHz": round(transition, 1),
            "modesMethod": self.modes.as_ref().map(|m| m.method.clone()),
            "predictedModes": predicted_modes,
            "predictedRt60": model_rt60,
            "predictedPositions": searches,
            "rt60": {"bands": bands, "broadband": opt(rt60.broadband.rt60, 3), "mid": opt(mid_rt60(rt60), 3),
                     "targetMid": opt(rt_target, 2), "details": details},
            "measuredModes": measured_modes,
            "stereoTriangle": triangle,
        })
    }
}

/// A JSON id as the Python's dict key (str of the value for non-strings).
fn id_key(v: &Value) -> String {
    py_str(v)
}

fn round_null(null: &Value) -> Value {
    let mut out = Map::new();
    for (k, v) in null.as_object().into_iter().flatten() {
        let value = match v {
            Value::Number(n) if n.is_f64() => rounded(n.as_f64().unwrap(), 1),
            other => other.clone(),
        };
        out.insert(k.clone(), value);
    }
    Value::Object(out)
}

/// Which mic calibration shaped these results, or a clear note that none did.
pub fn calibration_report(calibration: Option<&Calibration>) -> Value {
    let Some(cal) = calibration else {
        return json!({"applied": false,
                      "note": "Uncorrected: no calibration file was imported for this mic, so its own response is in every curve (an uncalibrated ECM8000 can be off by a few dB above ~5 kHz)."});
    };
    let correction = if cal.has_phase() { "magnitude and phase (impulse responses corrected)" } else { "magnitude only" };
    let mut out = Map::new();
    out.insert("applied".into(), json!(true));
    out.insert("correction".into(), json!(correction));
    for (k, v) in cal.summary() {
        out.insert(k, v);
    }
    Value::Object(out)
}

/// Delay each non-sub speaker so all arrive with the latest one at mic_id; also the latest one's id.
fn system_delays(results: &Results, members: &[String], mic_id: &str) -> (Vec<(String, f64)>, Value) {
    let timed: Vec<(String, f64)> = members
        .iter()
        .filter_map(|sid| {
            let r = result(results, sid);
            let pos = r.get("positions").get(mic_id)?;
            (r.role() != "sub").then(|| (sid.clone(), num(pos, "arrivalMs")))
        })
        .collect();
    if timed.is_empty() {
        return (vec![], Value::Null);
    }
    let latest = timed.iter().map(|(_, t)| *t).fold(f64::NEG_INFINITY, f64::max);
    let reference = timed.iter().find(|(_, t)| *t == latest).map(|(s, _)| s.clone());
    (timed.iter().map(|(s, t)| (s.clone(), latest - t)).collect(), json!(reference))
}

fn shift_positive(delays: Vec<(String, f64)>) -> Vec<(String, f64)> {
    let lowest = delays.iter().map(|(_, d)| *d).fold(f64::INFINITY, f64::min);
    if !delays.is_empty() && lowest < 0.0 {
        return delays.into_iter().map(|(s, d)| (s, d + -lowest)).collect();
    }
    delays
}

fn summarize(room: &Value, results: &Map<String, Value>, alignment: &Value, placement: &[Value], problems: &[Value], calibration: &Value) -> String {
    let mut parts: Vec<String> = vec![];
    if calibration["applied"] == json!(false) {
        parts.push("Mic uncalibrated: treble above ~5 kHz is approximate.".into());
    }
    let rt = &room["rt60"];
    if truthy(&rt["mid"]) {
        let target = if truthy(&rt["targetMid"]) { format!(" (about {:.2} s suits this room)", num(rt, "targetMid")) } else { String::new() };
        parts.push(format!("Mid-band RT60 is {:.2} s{target}.", num(rt, "mid")));
    }
    let modes: Vec<&Value> = room["measuredModes"].as_array().into_iter().flatten().filter(|m| text(m, "type") == "peak" && num(m, "gainDb") >= 5.0).collect();
    if !modes.is_empty() {
        let listed: Vec<String> = modes
            .iter()
            .take(4)
            .map(|m| {
                let label = m.get("nearestMode").filter(|n| truthy(n)).map(|n| format!(" ({})", py_str(&n["label"]))).unwrap_or_default();
                format!("{:.0} Hz{label}", num(m, "freqHz"))
            })
            .collect();
        parts.push(format!("Strongest room resonances: {}.", listed.join(", ")));
    }
    let mut nulls: Vec<i64> = results.values().flat_map(|r| r["nulls"].as_array().cloned().unwrap_or_default()).map(|n| num(&n, "freqHz") as i64).collect();
    nulls.sort();
    nulls.dedup();
    if !nulls.is_empty() {
        let listed: Vec<String> = nulls.iter().take(5).map(|n| n.to_string()).collect();
        parts.push(format!("Nulls that EQ cannot fix at {} Hz; fix those by moving speakers or the listening position.", listed.join(", ")));
    }
    let peq_count: usize = results.values().map(|r| r["suggestions"]["peq"].as_array().map_or(0, Vec::len)).sum();
    parts.push(format!("Suggested {peq_count} PEQ band(s) across {} speaker(s), mostly cuts.", results.len()));
    let delays: Vec<String> = alignment["delays"]
        .as_object()
        .into_iter()
        .flatten()
        .filter(|(_, d)| d.as_f64().unwrap_or(0.0) >= 0.1)
        .map(|(s, d)| format!("{} {:.2} ms", py_str(&results[s]["name"]), d.as_f64().unwrap_or(0.0)))
        .collect();
    if !delays.is_empty() {
        parts.push(format!("Delays to align at the listening position: {}.", delays.join(", ")));
    }
    if let Some(c) = alignment.get("crossover").filter(|c| truthy(c)) {
        parts.push(text(c, "message").to_string());
    }
    let polarity: Vec<String> = results
        .values()
        .filter(|r| r["role"] != json!("sub"))
        .map(|r| format!("{} {} ({:.2})", py_str(&r["name"]), text(&r["polarity"], "sign"), num(&r["polarity"], "confidence")))
        .collect();
    if !polarity.is_empty() {
        parts.push(format!("Polarity, with how far each reading can be trusted: {}.", polarity.join(", ")));
    }
    let high: Vec<&Value> = problems.iter().filter(|p| text(p, "severity") == "high").collect();
    if let Some(first) = high.first() {
        parts.push(format!("{} high-priority issue(s), e.g. {}", high.len(), text(first, "message")));
    }
    if let Some(first) = placement.first() {
        parts.push(format!("Top placement tip: {}", text(first, "message")));
    }
    parts.join(" ")
}

/// datetime.now(timezone.utc).isoformat(timespec="seconds"), e.g. 2026-10-15T09:41:07+00:00.
fn utc_now_iso() -> String {
    let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_secs()) as i64;
    let (days, rem) = (secs.div_euclid(86400), secs.rem_euclid(86400));
    // Civil date from days since 1970-01-01 (Howard Hinnant's algorithm).
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    format!("{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}+00:00", rem / 3600, rem % 3600 / 60, rem % 60)
}

/// The analysis of a manifest ({captures, room?, options?, micCalibrationFile?, micCalibration?}), as results.json
/// holds it.
pub fn run_analyze(manifest: &Value) -> Result<Value> {
    Analysis::new(manifest)?.run()
}
