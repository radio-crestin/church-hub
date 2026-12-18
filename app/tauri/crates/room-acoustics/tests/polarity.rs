//! The polarity verdict and its confidence: a clean
//! sign against an ambiguous one, the sign corrected for a flip the capture recorded in the chain, signs
//! that alternate from position to position, and one speaker genuinely wired the other way round.

mod common;

use room_acoustics::analyze::run_analyze;
use room_acoustics::timing::{arrival, relative_polarity};
use room_acoustics::util::write_wav;
use common::*;
use serde_json::{json, Value};

/// A direct sound with a reflection `delay_ms` later at `level` of it, measured through a real sweep.
fn with_reflection(amplitude: f64, delay_ms: f64, level: f64) -> Vec<f64> {
    let direct = impulse(5.0, amplitude, 0.5);
    let reflection = impulse(5.0 + delay_ms, amplitude * level, 0.5);
    direct.iter().zip(&reflection).map(|(a, b)| a + b).collect()
}

fn confidence(ir: &[f64]) -> (String, f64) {
    let p = arrival(ir, FS, None).polarity;
    (p.sign.to_string(), p.confidence)
}

#[test]
fn a_clean_direct_sound_reads_its_sign_with_full_confidence() {
    let (sign, clean) = confidence(&impulse(5.0, 1.0, 0.5));
    assert_eq!(sign, "normal");
    assert!(clean > 0.9, "a clean positive impulse should be beyond doubt, got {clean}");
    let (sign, inverted) = confidence(&impulse(5.0, -1.0, 0.5));
    assert_eq!(sign, "inverted");
    assert!(inverted > 0.9, "a clean negative impulse should be beyond doubt, got {inverted}");
}

#[test]
fn an_opposite_reflection_right_behind_the_direct_sound_takes_the_confidence_away() {
    let (_, clean) = confidence(&impulse(5.0, 1.0, 0.5));
    let (sign, muddled) = confidence(&with_reflection(1.0, 0.3, -0.8));
    assert_eq!(sign, "normal", "the sign is still read, it just cannot be trusted");
    assert!(muddled < 0.35, "0.3 ms behind at -2 dB should leave little confidence, got {muddled}");
    assert!(muddled < clean / 2.0, "{muddled} vs {clean}");
}

#[test]
fn noise_well_under_the_direct_sound_does_not_cost_confidence() {
    let mut noisy = impulse(5.0, 1.0, 0.5);
    let mut state = 12345u64;
    for v in noisy.iter_mut() {
        state = state.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        *v += ((state >> 11) as f64 / (1u64 << 53) as f64 - 0.5) * 0.02;
    }
    let (sign, got) = confidence(&noisy);
    assert_eq!(sign, "normal");
    assert!(got > 0.8, "noise 40 dB down should not decide the sign, got {got}");
}

#[test]
fn relative_polarity_tells_two_speakers_apart_wherever_they_sit() {
    let (a, b) = (impulse(5.0, 1.0, 0.5), impulse(7.0, 0.8, 0.5));
    let peak = |ir: &[f64]| arrival(ir, FS, None).peak_index;
    let same = relative_polarity(&a, peak(&a), &b, peak(&b), FS);
    let flipped: Vec<f64> = b.iter().map(|v| -v).collect();
    let opposite = relative_polarity(&a, peak(&a), &flipped, peak(&flipped), FS);
    assert!(same > 0.9, "the same polarity 2 ms apart should correlate, got {same}");
    assert!(opposite < -0.9, "an inverted speaker should anti-correlate, got {opposite}");
}

// ---------- the analysis ----------

struct Case {
    dir: std::path::PathBuf,
    captures: Vec<Value>,
    speakers: Vec<Value>,
    mics: Vec<Value>,
}

impl Case {
    fn new(name: &str) -> Self {
        Self { dir: temp_dir(name), captures: vec![], speakers: vec![], mics: vec![] }
    }

    fn speaker(&mut self, id: &str, role: &str, x: f64) -> &mut Self {
        self.speakers.push(json!({"id": id, "name": id, "role": role, "position": {"x": x, "y": 0.6, "z": 1.2}}));
        self
    }

    fn mic(&mut self, id: &str, y: f64) -> &mut Self {
        let primary = self.mics.is_empty();
        self.mics.push(json!({"id": id, "name": id, "position": {"x": 2.0, "y": y, "z": 1.2}, "primary": primary}));
        self
    }

    /// One capture of `speaker` at `mic`: a direct sound of the given sign through a real sweep, with a
    /// reflection just behind it when `muddle` asks for one, and the chain the capture recorded.
    fn capture(&mut self, speaker: &str, mic: &str, amplitude: f64, muddle: bool, chain: Value) -> &mut Self {
        let ir = measure_ir(&if muddle { with_reflection(amplitude, 0.3, -0.85) } else { impulse(5.0, amplitude, 0.5) }, 1.0);
        let path = self.dir.join(format!("{speaker}-{mic}.wav"));
        write_wav(&path, &ir, FS).unwrap();
        let mut entry = json!({"speakerId": speaker, "micPositionId": mic, "irPath": path.to_string_lossy(),
                               "sampleRate": FS, "synchronized": true});
        if chain != Value::Null {
            entry["chain"] = chain;
        }
        self.captures.push(entry);
        self
    }

    fn analyse(&self) -> Value {
        let manifest = json!({"room": {"name": "Hall", "dimensions": {"length": 12.0, "width": 9.0, "height": 5.0},
                                       "speakers": self.speakers, "micPositions": self.mics},
                              "captures": self.captures, "options": {"smoothing": "1/6"}});
        run_analyze(&manifest).unwrap()
    }
}

fn polarity_problems(results: &Value) -> Vec<&Value> {
    results["problems"].as_array().unwrap().iter().filter(|p| p["kind"] == "polarity").collect()
}

fn chain(stimulus_invert: &str) -> Value {
    json!({"stimulusInvert": stimulus_invert, "stimulusInvertNormally": "ON", "micTap": "AIN",
           "micInvert": null, "engine": false, "reference": false})
}

#[test]
fn a_flip_the_capture_recorded_in_the_chain_is_taken_back_out_and_explained() {
    use_temp_mode_cache();
    let mut case = Case::new("polarity-chain");
    case.speaker("left", "main-left", 1.0).speaker("right", "main-right", 3.0).mic("mlp", 2.2);
    // Both speakers are wired normally; the test channel's O was ON through every sweep.
    case.capture("left", "mlp", 1.0, false, chain("ON")).capture("right", "mlp", 1.0, false, chain("ON"));
    let results = case.analyse();
    for sid in ["left", "right"] {
        let polarity = &results["speakers"][sid]["polarity"];
        assert_eq!(polarity["sign"], "inverted", "{sid}: the measured sign is flipped back");
        assert_eq!(polarity["measuredSign"], "normal", "{sid}");
        assert_eq!(polarity["chainCorrected"], json!(true), "{sid}");
    }
    let note = polarity_problems(&results);
    assert_eq!(note.len(), 1, "one note, no problem to act on: {note:?}");
    assert_eq!(note[0]["severity"], "low");
    let message = note[0]["message"].as_str().unwrap();
    assert!(message.contains("recorded ON during the sweep"), "{message}");
    assert!(message.contains("mic cable"), "{message}");
    for sid in ["left", "right"] {
        assert_eq!(results["speakers"][sid]["suggestions"]["invertPolarity"], json!(false), "{sid}");
    }
}

#[test]
fn a_sign_that_changes_from_seat_to_seat_is_a_note_with_the_count_and_nothing_more() {
    use_temp_mode_cache();
    let mut case = Case::new("polarity-alternating");
    case.speaker("left", "main-left", 1.0);
    for (k, y) in [2.2, 3.0, 3.8, 4.6, 5.4].into_iter().enumerate() {
        let mic = format!("seat{k}");
        case.mic(&mic, y);
        // Two of the five seats read the other way round, each on a muddled direct sound.
        case.capture("left", &mic, if k < 2 { -1.0 } else { 1.0 }, true, Value::Null);
    }
    let results = case.analyse();
    let polarity = &results["speakers"]["left"]["polarity"];
    assert_eq!(polarity["positions"], "2 of 5 inverted");
    assert_eq!(polarity["sign"], "inverted", "the primary seat is one of the two");
    let confidence = polarity["confidence"].as_f64().unwrap();
    assert!(confidence < 0.3, "signs that disagree across seats cannot be trusted, got {confidence}");
    let found = polarity_problems(&results);
    assert_eq!(found.len(), 1, "a note and nothing else: {found:?}");
    assert_eq!(found[0]["severity"], "low", "never a problem to act on from a position-dependent sign");
    let message = found[0]["message"].as_str().unwrap();
    assert!(message.contains("inverted at 2 of 5 mic positions"), "{message}");
    assert!(message.contains("not recorded with these captures"), "{message}");
    assert_eq!(results["speakers"]["left"]["suggestions"]["invertPolarity"], json!(false));
    assert!(results["summary"].as_str().unwrap().contains(&format!("left inverted ({confidence:.2})")),
            "the summary shows the confidence: {}", results["summary"]);
}

#[test]
fn one_speaker_wired_the_other_way_round_is_the_only_one_asked_to_flip() {
    use_temp_mode_cache();
    let mut case = Case::new("polarity-relative");
    case.speaker("left", "main-left", 1.0).speaker("right", "main-right", 3.0);
    for (k, y) in [2.2, 3.4].into_iter().enumerate() {
        let mic = format!("seat{k}");
        case.mic(&mic, y);
        case.capture("left", &mic, 1.0, false, Value::Null);
        case.capture("right", &mic, -1.0, false, Value::Null);
    }
    let results = case.analyse();
    let relative = &results["speakers"]["right"]["relativePolarity"];
    assert_eq!(relative["referenceSpeakerId"], "left");
    assert_eq!(relative["sign"], "inverted");
    assert_eq!(relative["positions"], "2 of 2 opposite");
    assert!(relative["confidence"].as_f64().unwrap() > 0.9, "{relative}");
    assert_eq!(results["speakers"]["right"]["suggestions"]["invertPolarity"], json!(true));
    assert_eq!(results["speakers"]["left"]["suggestions"]["invertPolarity"], json!(false));
    assert_eq!(results["speakers"]["left"]["relativePolarity"], Value::Null, "the reference has nothing to compare to");
    let found = polarity_problems(&results);
    assert_eq!(found.len(), 1, "{found:?}");
    assert_eq!(found[0]["severity"], "high");
    let message = found[0]["message"].as_str().unwrap();
    assert!(message.contains("right is wired in inverted polarity against left"), "{message}");
    assert!(message.contains("2 of 2 opposite"), "{message}");
}

#[test]
fn the_reference_speaker_is_the_one_flipped_when_every_other_speaker_disagrees_with_it() {
    use_temp_mode_cache();
    let mut case = Case::new("polarity-reference-odd");
    case.speaker("left", "main-left", 1.0).speaker("right", "main-right", 3.0).speaker("centre", "center", 2.0);
    case.mic("mlp", 2.2);
    // left is the reference by role, and the only one wired the other way round.
    case.capture("left", "mlp", -1.0, false, Value::Null);
    case.capture("right", "mlp", 1.0, false, Value::Null);
    case.capture("centre", "mlp", 1.0, false, Value::Null);
    let results = case.analyse();
    assert_eq!(results["speakers"]["left"]["suggestions"]["invertPolarity"], json!(true));
    for sid in ["right", "centre"] {
        assert_eq!(results["speakers"][sid]["suggestions"]["invertPolarity"], json!(false), "{sid}");
        assert_eq!(results["speakers"][sid]["relativePolarity"]["sign"], "inverted", "{sid}");
    }
    let found = polarity_problems(&results);
    assert_eq!(found.len(), 1, "{found:?}");
    let message = found[0]["message"].as_str().unwrap();
    assert!(message.contains("left is wired in inverted polarity against the other speakers, which agree with each other"), "{message}");
}

fn use_temp_mode_cache() {
    static ONCE: std::sync::Once = std::sync::Once::new();
    ONCE.call_once(|| std::env::set_var("CHURCH_HUB_ROOM_MODES_CACHE", temp_dir("polarity-modes")));
}
