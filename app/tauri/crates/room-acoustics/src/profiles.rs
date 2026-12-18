//! Checks against the speakers' datasheet profiles: low-frequency extension and the sub crossover (profiles.py).

use crate::py::{float, truthy};
use crate::util::round_half_even;
use regex::Regex;
use serde_json::{json, Value};
use std::sync::LazyLock;

const LOSING_BASS_RATIO: f64 = 1.4;
const ROOM_GAIN_RATIO: f64 = 0.6;

static STATED_HZ: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)(\d+(?:\.\d+)?)\s*Hz").unwrap());

/// (frequency, which spec) of the lowest frequency the datasheet promises, or None.
pub fn low_limit(profile: Option<&Value>) -> Option<(f64, &'static str)> {
    if !truthy(profile) {
        return None;
    }
    let profile = profile?;
    if truthy(profile.get("frequencyRange10Db")) {
        return Some((float(profile["frequencyRange10Db"].get("minHz"))?, "-10 dB"));
    }
    if truthy(profile.get("frequencyRange3Db")) {
        return Some((float(profile["frequencyRange3Db"].get("minHz"))?, "-3 dB"));
    }
    let stated = profile.get("frequencyRangeStated").and_then(Value::as_str).unwrap_or("");
    let captures = STATED_HZ.captures(stated)?;
    Some((captures[1].parse().ok()?, "stated"))
}

/// Measured bass extension vs the datasheet: a speaker rolling off far higher than promised is a setup issue.
/// `name` and `passband_lo` are the analysed speaker's result name and eq.passbandHz[0].
pub fn profile_problems(speaker: &Value, name: &str, passband_lo: f64) -> Vec<Value> {
    let Some((limit, spec)) = low_limit(speaker.get("profile")) else { return vec![] };
    if limit == 0.0 || speaker.get("role").and_then(Value::as_str) == Some("sub") {
        return vec![];
    }
    let measured = passband_lo;
    if measured > LOSING_BASS_RATIO * limit {
        return vec![json!({"severity": "medium", "kind": "profile",
            "message": format!("{name} reaches only down to ~{measured:.0} Hz here, but its datasheet says {limit:.0} Hz \
                ({spec}): check its low-cut / contour switches, whether its bass port is blocked, and SBIR dips from nearby walls.")})];
    }
    if measured < ROOM_GAIN_RATIO * limit {
        return vec![json!({"severity": "low", "kind": "profile",
            "message": format!("{name} reaches down to ~{measured:.0} Hz here, below its datasheet {limit:.0} Hz ({spec}): \
                room gain from nearby boundaries; check it does not sound boomy.")})];
    }
    vec![]
}

/// Crossover the datasheets point to: about where the main starts to roll off, within the sub's range.
pub fn crossover_from_profiles(main: &Value, sub: &Value) -> Option<Value> {
    let (limit, spec) = low_limit(main.get("profile"))?;
    if limit == 0.0 {
        return None;
    }
    let factor = match spec {
        "-3 dB" => 1.25,
        "-10 dB" => 2.0,
        _ => 1.6,
    };
    #[allow(clippy::manual_clamp)] // Python's min/max, not np.clip
    let mut suggested = f64::min(150.0, f64::max(60.0, limit * factor));
    let name = |v: &Value| v.get("name").and_then(Value::as_str).unwrap_or("").to_string();
    let mut reason = format!("{} is specified down to {limit:.0} Hz ({spec})", name(main));
    let sub_top = sub.get("profile").and_then(|p| p.get("frequencyRange3Db")).and_then(|r| r.get("maxHz"));
    if truthy(sub_top) {
        let top = float(sub_top)?;
        if suggested > top {
            suggested = top;
            reason += &format!("; {} only reaches {top:.0} Hz", name(sub));
        }
    }
    Some(json!({"suggestedHz": round_half_even(suggested / 5.0) as i64 * 5, "reason": reason}))
}
