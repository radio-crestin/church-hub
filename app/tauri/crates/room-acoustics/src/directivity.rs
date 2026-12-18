//! Where a speaker points and how much quieter it is off-axis, from its aim/tilt and datasheet dispersion.

use crate::util::round;
use crate::value::{number, number_or, truthy};
use crate::vec3::Vec3;
use serde_json::{json, Value};

pub const REAR_DB: f64 = -15.0;
pub const FLOOR_DB: f64 = -20.0;

pub fn aim_vector(speaker: &Value) -> Vec3 {
    let aim = number_or(speaker, "aimDeg", 0.0).to_radians();
    let tilt = number_or(speaker, "tiltDeg", 0.0).to_radians();
    Vec3::new(aim.sin() * tilt.cos(), aim.cos() * tilt.cos(), tilt.sin())
}

/// (horizontal, vertical) degrees between the speaker's axis and a direction, in the speaker's own frame.
pub fn off_axis_angles(speaker: &Value, direction: Vec3) -> (f64, f64) {
    let forward = aim_vector(speaker);
    let right = forward.cross(Vec3::new(0.0, 0.0, 1.0));
    let right = if right.norm() > 1e-9 { right / right.norm() } else { Vec3::new(1.0, 0.0, 0.0) };
    let up = right.cross(forward);
    let d = direction / direction.norm();
    let (f, r, u) = (d.dot(forward), d.dot(right), d.dot(up));
    (r.atan2(f).to_degrees(), u.atan2(f.hypot(r)).to_degrees())
}

/// (H, V) coverage angles from the speaker's profile, or None (treated as unknown).
pub fn dispersion_of(speaker: &Value) -> Option<(f64, f64)> {
    let disp = speaker.get("profile")?.get("dispersion")?;
    if disp.as_object().is_none_or(|d| d.is_empty()) {
        return None;
    }
    Some((number(&disp["horizontalDeg"])?, number(&disp["verticalDeg"])?))
}

fn is_sub(speaker: &Value) -> bool {
    speaker.get("role").and_then(Value::as_str) == Some("sub")
}

/// Approximate level change toward a direction: 0 on axis, -6 dB at the coverage edge, -15 dB behind.
pub fn off_axis_db(speaker: &Value, direction: Vec3) -> f64 {
    if is_sub(speaker) {
        return 0.0;
    }
    let (h, v) = off_axis_angles(speaker, direction);
    if h.abs() > 90.0 {
        return REAR_DB;
    }
    let (ch, cv) = dispersion_of(speaker).unwrap_or((90.0, 60.0));
    let drop = -6.0 * ((h / (ch / 2.0)).powi(2) + (v / (cv / 2.0)).powi(2));
    FLOOR_DB.max(drop)
}

/// How far a listening position is from the speaker's axis, against its coverage angles.
pub fn coverage_check(speaker: &Value, target: Option<&Value>) -> Option<Value> {
    let sp = speaker.get("position").filter(|p| truthy(p))?;
    let tp = target.filter(|p| truthy(p))?;
    let direction = Vec3::from_json(tp)? - Vec3::from_json(sp)?;
    let (h, v) = off_axis_angles(speaker, direction);
    let coverage = dispersion_of(speaker);
    let needed_aim = direction.x.atan2(direction.y).to_degrees();
    let needed_tilt = direction.z.atan2(direction.x.hypot(direction.y)).to_degrees();
    let mut result = json!({
        "horizontalOffAxisDeg": round(h, 1), "verticalOffAxisDeg": round(v, 1),
        "aimToTargetDeg": round(needed_aim, 1), "tiltToTargetDeg": round(needed_tilt, 1),
        "coverageDeg": coverage.map(|(ch, cv)| json!([ch, cv])),
    });
    if let Some((ch, cv)) = coverage {
        result["insideCoverage"] = json!(h.abs() <= ch / 2.0 && v.abs() <= cv / 2.0);
    }
    Some(result)
}
