//! RT60 predicted from the room model's materials: ray-traced (traced_energy.rs) when a tracer is present, else
//! Eyring's formula.

use crate::geometry::RoomModel;
use crate::materials::BANDS;
use crate::placement::floor_grid;
use crate::traced_energy::reverberant_energy;
use crate::util::{log, round, Result};
use crate::vec3::Vec3;
use serde_json::{json, Map, Value};

/// Listening height of the points the reverberation is traced at.
const TRACE_HEIGHT_M: f64 = 1.2;
const TRACE_POINTS: usize = 4;

/// RT60 per octave band from the model's surfaces and their materials (an estimate, before measuring):
/// {bands: {"125": s, ...}, mid, method, note?}. Ray-traced where a tracer can, else Eyring's.
pub fn predicted_rt60(model: &RoomModel) -> Value {
    match traced_rt60(model) {
        Ok(Some(result)) => result,
        Ok(None) => eyring_rt60(model),
        Err(error) => {
            log(format!("The room could not be traced, so the RT60 is Eyring's: {error}"));
            eyring_rt60(model)
        }
    }
}

/// Eyring RT60 per octave band: a diffuse field, the absorption averaged over the surfaces.
pub fn eyring_rt60(model: &RoomModel) -> Value {
    let rt60 = BANDS.map(|band| {
        let alpha = model.mean_absorption(band).min(0.95);
        0.161 * model.volume / (-model.surface_area * (1.0 - alpha).ln())
    });
    result(model, rt60.map(Some), "Eyring, from materials")
}

fn traced_rt60(model: &RoomModel) -> Result<Option<Value>> {
    let points = trace_points(model);
    if points.is_empty() {
        return Ok(None);
    }
    let eyring = eyring_rt60(model);
    let Some(histogram) = reverberant_energy(model, &points, trace_duration_s(model))? else { return Ok(None) };
    let rt60 = histogram.rt60();
    if rt60.iter().all(Option::is_none) {
        return Ok(None);
    }
    // A band the decay couldn't be fitted in keeps Eyring's figure.
    let rt60 = std::array::from_fn(|i| rt60[i].or_else(|| eyring["bands"][format!("{}", BANDS[i])].as_f64()));
    Ok(Some(result(model, rt60, "ray tracing, from materials")))
}

/// How long to trace the room's reflections for: past Eyring's longest RT60, with room to spare where the room
/// decays slower than Eyring's diffuse field.
pub fn trace_duration_s(model: &RoomModel) -> f64 {
    let eyring = eyring_rt60(model);
    let longest = eyring["bands"].as_object().into_iter().flatten().filter_map(|(_, v)| v.as_f64()).fold(0.0, f64::max);
    (1.5 * longest + 0.2).clamp(0.5, 6.0)
}

/// A few points spread over the floor plan at listening height.
fn trace_points(model: &RoomModel) -> Vec<Vec3> {
    let extent = model.extent();
    let step = (extent.x.max(extent.y) / 4.0).max(0.25);
    let grid = floor_grid(model, model.min.z + TRACE_HEIGHT_M.min(0.5 * extent.z), step);
    let stride = grid.len().div_ceil(TRACE_POINTS).max(1);
    grid.into_iter().skip(stride / 2).step_by(stride).take(TRACE_POINTS).collect()
}

fn result(model: &RoomModel, rt60: [Option<f64>; 6], method: &str) -> Value {
    let mut bands = Map::new();
    for (band, rt) in BANDS.iter().zip(rt60) {
        bands.insert(format!("{band}"), json!(rt.map(|v| round(v, 2))));
    }
    let band = |k: &str| bands[k].as_f64().unwrap_or(f64::NAN);
    let mid = round((band("500") + band("1000")) / 2.0, 2);
    let mut result = json!({"bands": bands, "mid": mid, "method": method});
    let unknown = model.unknown_materials();
    if !unknown.is_empty() {
        let shown = unknown[..unknown.len().min(4)].join(", ");
        let more = if unknown.len() > 4 { "..." } else { "" };
        result["note"] = json!(format!(
            "The room model has no material for {} surface(s) ({shown}{more}); the predicted RT60 treats them as painted drywall.",
            unknown.len()));
    }
    result
}
