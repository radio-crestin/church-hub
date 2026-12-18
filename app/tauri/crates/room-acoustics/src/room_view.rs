//! `room-view`: predict's results plus what the app draws over the room's plan and 3D model: each surface's
//! absorption, the room modes' pressure and the predicted bass smoothness over the floor at listening height, and,
//! when a ray tracer is present (traced_energy.rs), the reverberation decay and per speaker the energy arriving at
//! the position it serves over time, with clarity, direct-to-reverberant ratio and critical distance.

use crate::directivity::off_axis_db;
use crate::geometry::{vec, RoomModel};
use crate::materials::{scattering, BANDS};
use crate::placement::band_score;
use crate::predict::{bass_sources, id_key, low_rt60, placed, room_modes, run_predict, target_of};
use crate::predicted_rt60::trace_duration_s;
use crate::roommodes::Modes;
use crate::traced_energy::{reflected_energy, reverberant_energy, EnergyHistogram, BIN_S};
use crate::util::{round, user_error, Result};
use crate::value::{str_of, truthy_field};
use crate::vec3::Vec3;
use serde_json::{json, Map, Value};

/// Modes whose pressure over the floor is mapped (the lowest ones: above them the modes overlap).
const MAPPED_MODES: usize = 16;
/// Grid cells across the room's longer side.
const FIELD_CELLS: f64 = 40.0;
const LISTENING_HEIGHT_M: f64 = 1.2;
/// Decay curves end here, below anything audible over a room's noise.
const DECAY_FLOOR_DB: f64 = -70.0;
/// A speaker's directivity factor, for its direct/reverberant balance (a sub is omni).
const SPEAKER_Q: f64 = 2.0;

pub fn run_room_view(config: &Value) -> Result<Value> {
    let mut result = run_predict(config)?;
    let empty = json!({});
    let room = truthy_field(config, "room").unwrap_or(&empty);
    let Some(model) = RoomModel::from_room(room)? else { return user_error("The room has neither a 3D model nor dimensions") };
    let placed = placed(room);
    let modes = room_modes(&model)?;
    let rt60_low = low_rt60(config, &result["room"]["predictedRt60"]);
    let listening = match placed.primary {
        Some(primary) => vec(&primary["position"])?,
        None => {
            let centre = 0.5 * (model.min + model.max);
            Vec3::new(centre.x, centre.y, model.min.z + LISTENING_HEIGHT_M)
        }
    };
    let sources = bass_sources(&placed).iter().map(|s| vec(&s["position"])).collect::<Result<Vec<_>>>()?;

    let duration = trace_duration_s(&model);
    let mut speakers = Map::new();
    for &speaker in &placed.speakers {
        let Some(target) = target_of(speaker, &placed.mics, placed.primary) else { continue };
        if let Some(acoustics) = speaker_acoustics(&model, speaker, target, duration)? {
            speakers.insert(id_key(speaker), acoustics);
        }
    }
    let decay = reverberant_energy(&model, &[listening], duration)?.map(|h| decay_json(&h));
    result["view"] = json!({
        "bands": BANDS,
        "surfaces": surfaces_json(&model),
        "field": field_json(&model, &modes, &sources, listening.z, rt60_low)?,
        "decay": decay,
        "speakers": speakers,
        "traced": crate::traced_energy::AVAILABLE,
    });
    Ok(result)
}

fn surfaces_json(model: &RoomModel) -> Vec<Value> {
    model
        .surfaces
        .iter()
        .map(|s| {
            json!({"id": s.id, "name": s.name, "kind": s.kind, "boundary": s.boundary, "material": s.material,
                   "absorption": BANDS.map(|b| round(s.absorption(b), 2)),
                   "scattering": scattering(s.material.as_deref())})
        })
        .collect()
}

/// A grid over the floor at height `z`: per cell centre inside the room, the lowest modes' relative pressure
/// (1 antinode, 0 node, sign the phase) and the predicted bass spread from the bass sources (dB, lower is smoother).
fn field_json(model: &RoomModel, modes: &Modes, sources: &[Vec3], z: f64, rt60_low: f64) -> Result<Value> {
    let extent = model.extent();
    let step = round((extent.x.max(extent.y) / FIELD_CELLS).clamp(0.05, 0.3), 2);
    let (nx, ny) = ((extent.x / step).ceil() as usize, (extent.y / step).ceil() as usize);
    let grid: Vec<Vec3> = (0..ny)
        .flat_map(|j| (0..nx).map(move |i| (i, j)))
        .map(|(i, j)| Vec3::new(model.min.x + (i as f64 + 0.5) * step, model.min.y + (j as f64 + 0.5) * step, z))
        .collect();
    let points: Vec<Vec3> = grid.iter().copied().zip(model.inside(&grid)).filter(|(_, inside)| *inside).map(|(p, _)| p).collect();
    let mapped = modes.len().min(MAPPED_MODES);
    let mut pressure = vec![Vec::with_capacity(points.len()); mapped];
    for &p in &points {
        for (values, relative) in pressure.iter_mut().zip(modes.relative(p)) {
            values.push(round(relative, 2));
        }
    }
    let spread: Option<Vec<f64>> =
        (!sources.is_empty()).then(|| points.iter().map(|&p| round(band_score(modes, sources, p, rt60_low), 1)).collect());
    Ok(json!({
        "z": round(z, 2), "step": step,
        "points": points.iter().map(|p| [round(p.x, 3), round(p.y, 3)]).collect::<Vec<_>>(),
        "modes": modes.listing(None).into_iter().take(mapped).zip(pressure)
            .map(|(mode, values)| json!({"freqHz": round(mode["freqHz"].as_f64().unwrap_or(f64::NAN), 1), "label": mode["label"], "pressure": values}))
            .collect::<Vec<_>>(),
        "bassSpreadDb": spread,
    }))
}

/// Schroeder decay per band (dB per BIN_S, down to DECAY_FLOOR_DB) and the RT60 each gives.
fn decay_json(histogram: &EnergyHistogram) -> Value {
    let curves: Vec<Vec<f64>> = (0..BANDS.len())
        .map(|band| {
            let total: f64 = histogram.bins.iter().map(|b| b[band]).sum();
            let mut remaining = total;
            let mut curve = Vec::new();
            for bin in &histogram.bins {
                let db = 10.0 * (remaining / total).log10();
                if db.is_nan() || db <= DECAY_FLOOR_DB {
                    break;
                }
                curve.push(round(db, 1));
                remaining -= bin[band];
            }
            curve
        })
        .collect();
    json!({"binMs": BIN_S * 1000.0, "curves": curves, "rt60": histogram.rt60().map(|rt| rt.map(|v| round(v, 2)))})
}

/// The sound of `speaker` at `target`: direct and ray-traced reflected energy, as an energy-time curve per BIN_S
/// (dB re the direct sound, all bands together) and clarity per band. None without a ray tracer.
fn speaker_acoustics(model: &RoomModel, speaker: &Value, target: &Value, duration: f64) -> Result<Option<Value>> {
    let (source, receiver) = (vec(&speaker["position"])?, vec(&target["position"])?);
    let Some(histogram) = reflected_energy(model, source, receiver, duration)? else { return Ok(None) };
    let distance = (receiver - source).norm().max(0.1);
    // Traced from an omnidirectional source: a speaker as loud on axis radiates 1/Q of its power (a sub is omni).
    let q = if str_of(speaker, "role") == Some("sub") { 1.0 } else { SPEAKER_Q };
    let direct = 10f64.powf(off_axis_db(speaker, receiver - source) / 10.0) / distance.powi(2);
    let reflected = |band: usize, bins: std::ops::Range<usize>| -> f64 {
        histogram.bins.get(bins).unwrap_or(&[]).iter().map(|b| b[band] / q).sum()
    };
    let all = 0..histogram.bins.len();
    let split = |ms: f64| (ms / 1000.0 / BIN_S).round() as usize;
    let clarity = |ms: f64| -> Vec<f64> {
        (0..BANDS.len())
            .map(|b| round(10.0 * ((direct + reflected(b, 0..split(ms))) / reflected(b, split(ms)..all.end).max(1e-30)).log10(), 1))
            .collect()
    };
    let drr: Vec<f64> = (0..BANDS.len()).map(|b| round(10.0 * (direct / reflected(b, all.clone()).max(1e-30)).log10(), 1)).collect();
    // Where the direct sound would fall to this position's reverberant level (500 Hz - 1 kHz).
    let reverberant = 0.5 * (reflected(2, all.clone()) + reflected(3, all.clone()));
    let critical = (direct * distance.powi(2) / reverberant.max(1e-30)).sqrt();
    let mut etc = Vec::new();
    for bin in &histogram.bins {
        let db = 10.0 * (bin.iter().sum::<f64>() / BANDS.len() as f64 / q / direct).log10();
        if etc.len() > 5 && (db.is_nan() || db <= DECAY_FLOOR_DB) {
            break;
        }
        etc.push(round(db.max(DECAY_FLOOR_DB), 1));
    }
    Ok(Some(json!({
        "targetId": target.get("id").cloned().unwrap_or(Value::Null),
        "distanceM": round(distance, 2),
        "binMs": BIN_S * 1000.0,
        "etcDb": etc,
        "c50Db": clarity(50.0), "c80Db": clarity(80.0), "drrDb": drr,
        "criticalDistanceM": round(critical, 2),
    })))
}
