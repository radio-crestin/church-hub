//! Concrete placement advice from the room's 3D model: listener position vs. mode nulls and walls, symmetry,
//! stereo triangle, aim and coverage, SBIR moves, and model-predicted seat / sub positions with smoother bass.

use crate::directivity::coverage_check;
use crate::dsp::stats::{geomspace, mean, std};
use crate::geometry::{vec, RoomModel};
use crate::roommodes::Modes;
use crate::sbir::distance_for_frequency;
use crate::util::{round, Result};
use crate::value::{number, opt_number, str_of, truthy};
use crate::vec3::Vec3;
use serde_json::{json, Value};

/// Closer than c/(4*350) ~ 0.25 m pushes the dip up where speakers are directional.
pub const FLUSH_SBIR_HZ: f64 = 350.0;
pub const DEFAULT_LOW_LIMIT_HZ: f64 = 70.0;
pub const NULL_PRESSURE: f64 = 0.15;
pub const SEARCH_BAND: (f64, f64) = (25.0, 120.0);
pub const WALL_MARGIN_M: f64 = 0.45;
pub const SEAT_GAIN_DB: f64 = 1.5;
pub const SUB_GAIN_DB: f64 = 2.0;

/// One piece of advice: {message, priority, predicted?, speakerId?, micPositionId?}.
pub fn advice(message: String, priority: &str, speaker_id: Option<&Value>, mic_position_id: Option<&Value>, predicted: bool) -> Value {
    let mut item = json!({"message": message, "priority": priority});
    if predicted {
        item["predicted"] = json!(true);
    }
    if let Some(id) = speaker_id.filter(|v| truthy(v)) {
        item["speakerId"] = id.clone();
    }
    if let Some(id) = mic_position_id.filter(|v| truthy(v)) {
        item["micPositionId"] = id.clone();
    }
    item
}

/// A speaker's or position's name, as the Python's f-strings print it.
fn name_of(item: &Value) -> String {
    match item.get("name") {
        Some(Value::String(s)) => s.clone(),
        Some(v) => v.to_string(),
        None => "None".into(),
    }
}

fn position_of(item: &Value) -> Result<Vec3> {
    vec(&item["position"])
}

// ---------- listener ----------

pub fn listener_checks(mic: &Value, model: &RoomModel, modes: Option<&Modes>) -> Result<Vec<Value>> {
    let mut out = Vec::new();
    let pos = position_of(mic)?;
    let id = mic.get("id");
    let clear = model.clearances(pos);
    if let (Some(back), Some(surface)) = (clear.back.distance_m, &clear.back.surface) {
        if back < 0.6 {
            out.push(advice(
                format!("The listening position is only {back:.2} m from the {surface}: expect bass build-up and a strong rear reflection; move it forward if possible."),
                "medium", None, id, false));
        }
    }
    if let (Some(left), Some(right)) = (clear.left.distance_m, clear.right.distance_m) {
        let off_centre = (right - left) / 2.0;
        if off_centre.abs() > 0.15f64.max(0.03 * (left + right)) {
            let side = if off_centre > 0.0 { "left" } else { "right" };
            let (left_surface, right_surface) = (clear.left.surface.unwrap_or_default(), clear.right.surface.unwrap_or_default());
            out.push(advice(
                format!("The listening position is {:.2} m {side} of the room's centreline at this depth ({left:.2} m to the {left_surface}, {right:.2} m to the {right_surface}); move it to x={:.2} m so both sides see the same room.",
                        off_centre.abs(), pos.x + off_centre),
                "medium", None, id, false));
        }
    }
    if let Some(modes) = modes.filter(|m| !m.is_empty()) {
        let relative = modes.relative(pos);
        let nulls: Vec<String> = (0..modes.len())
            .filter(|&i| modes.freqs[i] <= SEARCH_BAND.1 && relative[i].abs() < NULL_PRESSURE)
            .map(|i| format!("{:.0} Hz ({})", modes.freqs[i], modes.info[i].label))
            .collect();
        if !nulls.is_empty() {
            let listed = nulls[..nulls.len().min(3)].join(", ");
            out.push(advice(
                format!("The listening position sits in a pressure null of {listed}: those notes will be weak here whatever the EQ does; see the predicted seat position below."),
                "medium", None, id, false));
        }
    }
    Ok(out)
}

// ---------- model-predicted positions ----------

/// Std-dev (dB) of the predicted bass response at receiver from the given sources (power sum).
pub fn band_score(modes: &Modes, sources: &[Vec3], receiver: Vec3, rt60: f64) -> f64 {
    let freqs = geomspace(SEARCH_BAND.0, SEARCH_BAND.1, 60);
    let mut power = vec![0.0; freqs.len()];
    for &s in sources {
        for (p, db) in power.iter_mut().zip(modes.response_db(s, receiver, &freqs, rt60)) {
            *p += 10f64.powf(db / 10.0);
        }
    }
    let levels: Vec<f64> = power.iter().map(|p| 10.0 * p.log10()).collect();
    std(&levels)
}

/// np.arange(start, stop, step), value for value: numpy steps by (start + step) - start, not by step.
fn arange(start: f64, stop: f64, step: f64) -> Vec<f64> {
    let count = ((stop - start) / step).ceil().max(0.0) as usize;
    let delta = (start + step) - start;
    (0..count).map(|i| start + i as f64 * delta).collect()
}

/// Points on a floor-parallel grid at height z, at least WALL_MARGIN_M inside the room on every side.
pub fn floor_grid(model: &RoomModel, z: f64, step: f64) -> Vec<Vec3> {
    let xs = arange(model.min.x + WALL_MARGIN_M, model.max.x - WALL_MARGIN_M + 1e-9, step);
    let ys = arange(model.min.y + WALL_MARGIN_M, model.max.y - WALL_MARGIN_M + 1e-9, step);
    let points: Vec<Vec3> = xs.iter().flat_map(|&x| ys.iter().map(move |&y| Vec3::new(x, y, z))).collect();
    let mut ok = model.inside(&points);
    for (dx, dy) in [(WALL_MARGIN_M, 0.0), (-WALL_MARGIN_M, 0.0), (0.0, WALL_MARGIN_M), (0.0, -WALL_MARGIN_M)] {
        let shifted: Vec<Vec3> = points.iter().map(|p| *p + Vec3::new(dx, dy, 0.0)).collect();
        for (o, inside) in ok.iter_mut().zip(model.inside(&shifted)) {
            *o &= inside;
        }
    }
    points.into_iter().zip(ok).filter(|(_, o)| *o).map(|(p, _)| p).collect()
}

fn rounded_point(p: Vec3) -> Value {
    p.as_point()
}

/// Candidates by score, best first (stable for ties, like Python's sorted).
fn by_score(mut scored: Vec<(f64, Vec3)>) -> Vec<(f64, Vec3)> {
    scored.sort_by(|a, b| a.0.total_cmp(&b.0));
    scored
}

/// Best listening spot on the same left-right position (front/back move) for smooth predicted bass.
pub fn seat_search(model: &RoomModel, modes: &Modes, sources: &[Vec3], mic: &Value, rt60: f64) -> Result<(Option<Value>, Vec<Value>)> {
    let pos = position_of(mic)?;
    let current = band_score(modes, sources, pos, rt60);
    let candidates: Vec<Vec3> = floor_grid(model, pos.z, 0.05).into_iter().filter(|p| (p.x - pos.x).abs() < 0.026).collect();
    if candidates.is_empty() {
        return Ok((None, vec![]));
    }
    let scored = by_score(candidates.into_iter().map(|p| (band_score(modes, sources, p, rt60), p)).collect());
    let (best_score, best) = scored[0];
    let result = json!({"currentSpreadDb": round(current, 1), "bestSpreadDb": round(best_score, 1),
                        "best": rounded_point(best)});
    if current - best_score < SEAT_GAIN_DB {
        return Ok((Some(result), vec![]));
    }
    let direction = if best.y > pos.y { "further back" } else { "further forward" };
    let message = format!(
        "The 3D model predicts smoother bass {:.2} m {direction} (y={:.2} m): the 25-120 Hz response varies {best_score:.1} dB there vs {current:.1} dB at the current seat. Measure there to confirm.",
        (best.y - pos.y).abs(), best.y);
    Ok((Some(result), vec![advice(message, "medium", None, mic.get("id"), true)]))
}

/// Floor positions where the model predicts the sub gives the smoothest bass at the listening seats.
pub fn sub_search(model: &RoomModel, modes: &Modes, sub: &Value, seats: &[Vec3], rt60: f64) -> Result<(Option<Value>, Vec<Value>)> {
    let Some(position) = sub.get("position").filter(|p| truthy(p)) else { return Ok((None, vec![])) };
    if seats.is_empty() {
        return Ok((None, vec![]));
    }
    let source = vec(position)?;
    let score = |s: Vec3| mean(&seats.iter().map(|&seat| band_score(modes, &[s], seat, rt60)).collect::<Vec<_>>());
    let z = 0.25f64.max(source.z);
    let current = score(source);
    let candidates = floor_grid(model, z, 0.25);
    if candidates.is_empty() {
        return Ok((None, vec![]));
    }
    let scored = by_score(candidates.into_iter().map(|c| (score(c), c)).collect());
    let (best_score, best) = scored[0];
    let top: Vec<Value> = scored
        .iter()
        .take(3)
        .map(|&(s, c)| {
            let mut item = rounded_point(c);
            item["spreadDb"] = json!(round(s, 1));
            item
        })
        .collect();
    let result = json!({"currentSpreadDb": round(current, 1), "bestSpreadDb": round(best_score, 1), "best": top});
    if current - best_score < SUB_GAIN_DB {
        return Ok((Some(result), vec![]));
    }
    let message = format!(
        "The 3D model predicts {} would give smoother bass at the listening position(s) from x={:.2}, y={:.2} m (25-120 Hz varies {best_score:.1} dB there vs {current:.1} dB now). Try it there and re-measure.",
        name_of(sub), best.x, best.y);
    Ok((Some(result), vec![advice(message, "medium", sub.get("id"), None, true)]))
}

// ---------- speakers ----------

pub fn symmetry_checks(left: &Value, right: &Value, model: &RoomModel) -> Result<Vec<Value>> {
    let mut out = Vec::new();
    let (lp, rp) = (position_of(left)?, position_of(right)?);
    let left_gap = model.clearances(lp).left.distance_m;
    let right_gap = model.clearances(rp).right.distance_m;
    if let (Some(l), Some(r)) = (left_gap, right_gap) {
        if (l - r).abs() > 0.1 {
            let mean_gap = (l + r) / 2.0;
            out.push(advice(
                format!("Main speakers are not symmetric to the side walls: left is {l:.2} m from its wall, right is {r:.2} m from its wall. Set both to ~{mean_gap:.2} m."),
                "medium", None, None, false));
        }
    }
    if (lp.y - rp.y).abs() > 0.05 {
        out.push(advice(
            format!("Main speakers are at different distances from the front wall (left {:.2} m, right {:.2} m); match them for symmetric bass and imaging.", lp.y, rp.y),
            "medium", None, None, false));
    }
    if (lp.z - rp.z).abs() > 0.1 {
        out.push(advice(
            format!("Main speakers are at different heights (left {:.2} m, right {:.2} m).", lp.z, rp.z),
            "low", None, None, false));
    }
    Ok(out)
}

pub fn horizontal_distance(a: Vec3, b: Vec3) -> f64 {
    (a.x - b.x).hypot(a.y - b.y)
}

/// Equilateral-triangle check for a stereo pair: 60 degrees, equal distances. Returns (advice, info).
pub fn stereo_triangle(left: &Value, right: &Value, mic: &Value) -> Result<(Vec<Value>, Option<Value>)> {
    let (lp, rp, mp) = (position_of(left)?, position_of(right)?, position_of(mic)?);
    let spacing = horizontal_distance(lp, rp);
    let (dl, dr) = (horizontal_distance(lp, mp), horizontal_distance(rp, mp));
    if spacing < 0.2 || dl < 0.2 || dr < 0.2 {
        return Ok((vec![], None));
    }
    let cos_angle = (dl * dl + dr * dr - spacing * spacing) / (2.0 * dl * dr);
    let angle = cos_angle.clamp(-1.0, 1.0).acos().to_degrees();
    let info = json!({"spacingM": round(spacing, 2), "leftDistanceM": round(dl, 2), "rightDistanceM": round(dr, 2),
                      "angleDeg": round(angle, 1), "micPositionId": mic.get("id").cloned().unwrap_or(Value::Null)});
    let (left_name, right_name) = (name_of(left), name_of(right));
    let mut out = Vec::new();
    if (dl - dr).abs() > 0.05 * dl.max(dr) {
        out.push(advice(
            format!("The listener is {dl:.2} m from {left_name} and {dr:.2} m from {right_name}; centre the listener or delay the nearer speaker (see alignment delays)."),
            "medium", None, mic.get("id"), false));
    }
    if (angle - 60.0).abs() > 10.0 {
        let mid_y = (lp.y + rp.y) / 2.0;
        let ideal_y = mid_y + spacing * 3f64.sqrt() / 2.0;
        out.push(advice(
            format!("{left_name} and {right_name} are {spacing:.2} m apart and form a {angle:.0} degree angle at the listener (ideal 60). For an equilateral triangle put the listener {spacing:.2} m from each (y={ideal_y:.2} m on their centreline), or set them {:.2} m apart.",
                    (dl + dr) / 2.0),
            "medium", None, mic.get("id"), false));
    }
    Ok((out, Some(info)))
}

/// Toe-in / tilt toward the position the speaker serves, and whether that position is inside its coverage.
pub fn aim_check(speaker: &Value, mic: &Value) -> Vec<Value> {
    let Some(check) = coverage_check(speaker, mic.get("position")) else { return vec![] };
    if str_of(speaker, "role") == Some("sub") {
        return vec![];
    }
    let mut out = Vec::new();
    let (h, v) = (check["horizontalOffAxisDeg"].as_f64().unwrap_or(0.0), check["verticalOffAxisDeg"].as_f64().unwrap_or(0.0));
    let outside = check.get("insideCoverage") == Some(&Value::Bool(false));
    let priority = if outside { "high" } else { "low" };
    let coverage = check["coverageDeg"].as_array().map(|c| (number(&c[0]).unwrap_or(0.0), number(&c[1]).unwrap_or(0.0)));
    let (name, place) = (name_of(speaker), name_of(mic));
    let (speaker_id, mic_id) = (speaker.get("id"), mic.get("id"));
    if h.abs() > 10.0 && speaker.get("aimDeg").is_some_and(|a| !a.is_null()) {
        let covers = coverage.map_or(String::new(), |(ch, _)| format!(" (it covers ±{:.0} degrees)", ch / 2.0));
        let aim = check["aimToTargetDeg"].as_f64().unwrap_or(0.0);
        let side = if h < 0.0 { "left" } else { "right" };
        out.push(advice(format!("{name} points {:.0} degrees {side} of {place}; turn it to {aim:.0} degrees{covers}.", h.abs()),
                        priority, speaker_id, mic_id, false));
    }
    let vertical_limit = coverage.map_or(20.0, |(_, cv)| cv / 2.0);
    if v.abs() > 10f64.max(0.6 * vertical_limit) {
        let covers = coverage.map_or(String::new(), |(_, cv)| format!(" (vertical coverage ±{:.0} degrees)", cv / 2.0));
        let tilt = check["tiltToTargetDeg"].as_f64().unwrap_or(0.0);
        let side = if v > 0.0 { "above" } else { "below" };
        out.push(advice(format!("{place} is {:.0} degrees {side} {name}'s axis; tilt it to {tilt:.0} degrees{covers}.", v.abs()),
                        priority, speaker_id, mic_id, false));
    }
    out
}

/// For each wall dip that shows up in the measurement, the distances that move it out of harm's way.
pub fn sbir_moves(speaker: &Value, sbir_items: &[Value], low_limit_hz: Option<f64>) -> Vec<Value> {
    let low_limit = low_limit_hz.filter(|&f| f != 0.0).unwrap_or(DEFAULT_LOW_LIMIT_HZ);
    let mut out = Vec::new();
    for item in sbir_items {
        let kind = str_of(item, "surfaceKind").unwrap_or("wall");
        if !item["dipFound"].as_bool().unwrap_or(false) || !matches!(kind, "wall" | "step") {
            continue;
        }
        let close = distance_for_frequency(FLUSH_SBIR_HZ);
        let far = distance_for_frequency(low_limit);
        let field = |k: &str| opt_number(item, k).unwrap_or(f64::NAN);
        let dip_db = field("dipDb");
        let message = format!(
            "Move {} from {:.2} m to {close:.2} m (or >= {far:.1} m) from the {} to shift the SBIR dip at {:.0} Hz (measured {dip_db:.0} dB deep at {:.0} Hz).",
            name_of(speaker), field("distanceM"), str_of(item, "boundary").unwrap_or(""), field("freqHz"), field("measuredDipHz"));
        out.push(advice(message, if dip_db >= 6.0 { "high" } else { "medium" }, speaker.get("id"), None, false));
    }
    out
}
