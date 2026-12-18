//! The parameters, programs and state both halves of the plugin share.

use std::sync::atomic::{AtomicU64, Ordering};

pub const GAIN: u32 = 0;
pub const MODE: u32 = 1;
pub const LATENCY: u32 = 2;
pub const CRASH: u32 = 3;
pub const PROGRAM: u32 = 4;
pub const COUNT: usize = 5;

/// Units (parameter groups): the root holds the program list.
pub const ROOT_UNIT: i32 = 0;
pub const MAIN_UNIT: i32 = 1;
pub const TEST_UNIT: i32 = 2;
pub const PROGRAM_LIST: i32 = 1;

pub const MODES: [&str; 3] = ["Clean", "Warm", "Hot"];

/// Factory programs: name, gain (dB), mode.
pub const PROGRAMS: [(&str, f64, f64); 3] = [("Default", 0.0, 0.0), ("Quiet", -12.0, 0.0), ("Loud", 6.0, 2.0)];

pub struct ParamDef {
    pub name: &'static str,
    pub units: &'static str,
    pub unit_id: i32,
    pub min: f64,
    pub max: f64,
    pub default: f64,
    /// 0: continuous.
    pub steps: i32,
}

/// Indexed by parameter id.
pub const PARAMS: [ParamDef; COUNT] = [
    ParamDef { name: "Gain", units: "dB", unit_id: MAIN_UNIT, min: -60.0, max: 12.0, default: 0.0, steps: 0 },
    ParamDef { name: "Mode", units: "", unit_id: MAIN_UNIT, min: 0.0, max: 2.0, default: 0.0, steps: 2 },
    ParamDef { name: "Latency", units: "samples", unit_id: TEST_UNIT, min: 0.0, max: 512.0, default: 0.0, steps: 512 },
    ParamDef { name: "Crash", units: "", unit_id: TEST_UNIT, min: 0.0, max: 1.0, default: 0.0, steps: 1 },
    ParamDef { name: "Program", units: "", unit_id: ROOT_UNIT, min: 0.0, max: 2.0, default: 0.0, steps: 2 },
];

pub fn def(id: u32) -> Option<&'static ParamDef> {
    PARAMS.get(id as usize)
}

pub fn to_plain(id: u32, normalized: f64) -> f64 {
    let Some(def) = def(id) else { return 0.0 };
    let plain = def.min + normalized.clamp(0.0, 1.0) * (def.max - def.min);
    if def.steps > 0 {
        plain.round()
    } else {
        plain
    }
}

pub fn to_normalized(id: u32, plain: f64) -> f64 {
    let Some(def) = def(id) else { return 0.0 };
    ((plain - def.min) / (def.max - def.min)).clamp(0.0, 1.0)
}

/// The value as the plugin shows it ("-6.0 dB", "Warm").
pub fn text(id: u32, plain: f64) -> Option<String> {
    let index = plain.round().max(0.0) as usize;
    Some(match id {
        GAIN => format!("{plain:.1} dB"),
        MODE => MODES.get(index)?.to_string(),
        LATENCY => format!("{index} samples"),
        CRASH => (if plain >= 0.5 { "On" } else { "Off" }).to_string(),
        PROGRAM => PROGRAMS.get(index)?.0.to_string(),
        _ => return None,
    })
}

/// The plain value `text` stands for ("-6 dB" → -6, "hot" → 2).
pub fn parse(id: u32, text: &str) -> Option<f64> {
    let text = text.trim();
    let by_name = |names: &[&str]| names.iter().position(|n| n.eq_ignore_ascii_case(text)).map(|i| i as f64);
    match id {
        GAIN | LATENCY => leading_number(text),
        MODE => by_name(&MODES).or_else(|| leading_number(text)),
        PROGRAM => by_name(&PROGRAMS.map(|p| p.0)).or_else(|| leading_number(text)),
        CRASH => by_name(&["off", "on"]).or_else(|| leading_number(text)),
        _ => None,
    }
}

fn leading_number(text: &str) -> Option<f64> {
    let end = text.find(|c: char| !(c.is_ascii_digit() || matches!(c, '-' | '+' | '.'))).unwrap_or(text.len());
    text[..end].parse().ok()
}

/// Normalized values, by parameter id.
pub struct Values([AtomicU64; COUNT]);

impl Values {
    pub fn new() -> Values {
        Values(std::array::from_fn(|id| AtomicU64::new(to_normalized(id as u32, PARAMS[id].default).to_bits())))
    }

    pub fn get(&self, id: u32) -> f64 {
        self.0.get(id as usize).map_or(0.0, |v| f64::from_bits(v.load(Ordering::Relaxed)))
    }

    pub fn plain(&self, id: u32) -> f64 {
        to_plain(id, self.get(id))
    }

    /// Sets a normalized value (a program change also sets the program's values); false for an
    /// unknown id.
    pub fn set(&self, id: u32, normalized: f64) -> bool {
        let Some(value) = self.0.get(id as usize) else { return false };
        value.store(normalized.clamp(0.0, 1.0).to_bits(), Ordering::Relaxed);
        if id == PROGRAM {
            let (_, gain, mode) = PROGRAMS[self.plain(PROGRAM) as usize];
            self.set(GAIN, to_normalized(GAIN, gain));
            self.set(MODE, to_normalized(MODE, mode));
        }
        true
    }

    /// The state: a magic and the saved values (not Crash: a restored plugin shouldn't crash).
    pub fn save(&self) -> Vec<u8> {
        let mut data = STATE_MAGIC.to_vec();
        for id in SAVED {
            data.extend_from_slice(&self.get(id).to_le_bytes());
        }
        data
    }

    pub fn load(&self, data: &[u8]) -> bool {
        let Some(values) = data.strip_prefix(STATE_MAGIC.as_slice()) else { return false };
        if values.len() < SAVED.len() * 8 {
            return false;
        for (id, bytes) in SAVED.into_iter().zip(values.as_chunks::<8>().0) {
            self.0[id as usize].store(f64::from_le_bytes(*bytes).to_bits(), Ordering::Relaxed);
            self.0[id as usize].store(f64::from_le_bytes(bytes.try_into().unwrap()).to_bits(), Ordering::Relaxed);
        }
        true
    }
}

const STATE_MAGIC: &[u8; 4] = b"AIMV";
const SAVED: [u32; 4] = [GAIN, MODE, LATENCY, PROGRAM];
pub const STATE_SIZE: usize = 4 + 8 * SAVED.len();
