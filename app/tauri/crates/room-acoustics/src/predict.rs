//! Predictions from the room's 3D model alone, before (or between) measurements: room modes and where each
//! listening position sits in them, the strongest early reflections per speaker with the spots to treat,
//! speaker-boundary dips, RT60 from the materials, aim/coverage, model-predicted better seat/sub positions and the
//! predicted bass curve per speaker.

use crate::directivity::coverage_check;
use crate::dsp::stats::{geomspace, median};
use crate::geometry::{distance, vec, RoomModel};
use crate::placement::{aim_check, band_score, listener_checks, seat_search, stereo_triangle, sub_search, symmetry_checks};
use crate::predicted_rt60::predicted_rt60;
use crate::reflections::{path_summary, predicted_paths};
use crate::roommodes::{predict_modes, Modes};
use crate::sbir::{distance_for_frequency, sbir_frequency, MAX_HZ as SBIR_MAX_HZ, MIN_HZ as SBIR_MIN_HZ};
use crate::util::{round, rounded, user_error, Result};
use crate::value::{list, number, str_of, truthy, truthy_field};
use serde_json::{json, Map, Value};

pub const MODES_MAX_HZ: f64 = 150.0;
pub const REFLECTIONS_SHOWN: usize = 6;
pub const BASS_PLOT_BAND: (f64, f64) = (20.0, 200.0);
/// Points of the predicted bass curves, log-spaced over BASS_PLOT_BAND.
const BASS_POINTS: usize = 120;

/// The mic position a speaker serves (servesPositionId), else the primary one.
pub fn target_of<'a>(speaker: &Value, mics: &[&'a Value], primary: Option<&'a Value>) -> Option<&'a Value> {
    let serves = speaker.get("servesPositionId").filter(|v| !v.is_null());
    let served = serves.and_then(|id| mics.iter().copied().find(|m| m.get("id") == Some(id)));
    served.or(primary)
}

pub fn id_key(item: &Value) -> String {
    match item.get("id") {
        Some(Value::String(s)) => s.clone(),
        Some(v) => v.to_string(),
        None => "None".into(),
    }
}

pub fn speaker_prediction(model: &RoomModel, modes: &Modes, speaker: &Value, target: &Value, rt60_low: f64) -> Result<Value> {
    let (position, target_position) = (vec(&speaker["position"])?, vec(&target["position"])?);
    let mut out = json!({
        "name": speaker["name"], "role": speaker["role"],
        "targetMicPositionId": target.get("id").cloned().unwrap_or(Value::Null),
        "distanceM": rounded(distance(&speaker["position"], &target["position"])?, 2),
    });
    if let Some(coverage) = coverage_check(speaker, target.get("position")) {
        out["coverage"] = coverage;
    }
    if str_of(speaker, "role") != Some("sub") {
        let mut strongest = predicted_paths(model, speaker, target_position)?;
        strongest.sort_by(|a, b| b.level_db.total_cmp(&a.level_db));
        strongest.truncate(REFLECTIONS_SHOWN);
        strongest.sort_by(|a, b| a.delay_ms.total_cmp(&b.delay_ms));
        out["reflections"] = strongest.iter().map(path_summary).collect();
    }
    let near = model.nearby_surfaces(position, distance_for_frequency(SBIR_MIN_HZ));
    out["sbir"] = near
        .iter()
        .filter(|n| (SBIR_MIN_HZ..=SBIR_MAX_HZ).contains(&sbir_frequency(n.distance_m)))
        .map(|n| {
            json!({"boundary": model.surfaces[n.surface].name, "distanceM": round(n.distance_m, 2),
                   "freqHz": round(sbir_frequency(n.distance_m), 1)})
        })
        .collect();
    if !modes.is_empty() {
        let (at_speaker, at_target) = (modes.relative(position), modes.relative(target_position));
        let coupling: Vec<f64> = at_speaker.iter().zip(&at_target).map(|(a, b)| a * b).collect();
        let mut order: Vec<usize> = (0..coupling.len()).collect();
        order.sort_by(|&a, &b| coupling[b].abs().total_cmp(&coupling[a].abs()));
        let mut strong: Vec<usize> = order.into_iter().take(4).collect();
        strong.sort_unstable();
        out["strongestModes"] = strong
            .iter()
            .map(|&i| json!({"freqHz": round(modes.freqs[i], 1), "label": modes.info[i].label, "coupling": round(coupling[i], 2)}))
            .collect();
        out["bassSpreadDb"] = json!(round(band_score(modes, &[position], target_position, rt60_low), 1));
    }
    Ok(out)
}

/// The modes up to MODES_MAX_HZ, with each mode's relative pressure at every mic position.
fn mode_listing(modes: &Modes, mics: &[&Value]) -> Result<Vec<Value>> {
    let at_mics = mics.iter().map(|m| Ok((id_key(m), modes.relative(vec(&m["position"])?)))).collect::<Result<Vec<_>>>()?;
    let mut listing = modes.listing(Some(MODES_MAX_HZ));
    for (i, mode) in listing.iter_mut().enumerate() {
        mode["freqHz"] = json!(round(mode["freqHz"].as_f64().unwrap_or(f64::NAN), 1));
        let at: Map<String, Value> = at_mics.iter().map(|(id, rel)| (id.clone(), json!(round(rel[i], 2)))).collect();
        mode["atPositions"] = Value::Object(at);
    }
    Ok(listing)
}

/// What a predict config places in the room: speakers and mic positions that have a position, and the primary mic
/// position (else the first).
pub struct Placed<'a> {
    pub speakers: Vec<&'a Value>,
    pub mics: Vec<&'a Value>,
    pub primary: Option<&'a Value>,
}

pub fn placed(room: &Value) -> Placed<'_> {
    let speakers: Vec<&Value> = list(room, "speakers").iter().filter(|s| truthy_field(s, "position").is_some()).collect();
    let mics: Vec<&Value> = list(room, "micPositions").iter().filter(|m| truthy_field(m, "position").is_some()).collect();
    let primary = mics.iter().copied().find(|m| m.get("primary").is_some_and(truthy)).or(mics.first().copied());
    Placed { speakers, mics, primary }
}

/// The room's modes, as far up as predict lists them.
pub fn room_modes(model: &RoomModel) -> Result<Modes> {
    predict_modes(model, if model.box_dimensions.is_some() { 300.0 } else { MODES_MAX_HZ })
}

/// The low-frequency RT60 the bass predictions use: the config's, else the predicted one at 125 Hz.
pub fn low_rt60(config: &Value, rt60: &Value) -> f64 {
    truthy_field(config, "rt60").and_then(number).unwrap_or_else(|| rt60["bands"]["125"].as_f64().unwrap_or(0.5))
}

fn role_of(s: &Value) -> String {
    str_of(s, "role").unwrap_or("").to_string()
}

/// The speakers the bass at the primary position comes from: the subs, else the mains serving it.
pub fn bass_sources<'a>(placed: &Placed<'a>) -> Vec<&'a Value> {
    let subs: Vec<&Value> = placed.speakers.iter().copied().filter(|s| role_of(s) == "sub").collect();
    if !subs.is_empty() {
        return subs;
    }
    let Some(primary) = placed.primary else { return vec![] };
    placed
        .speakers
        .iter()
        .copied()
        .filter(|s| role_of(s) != "sub" && target_of(s, &placed.mics, Some(primary)).is_some_and(|t| std::ptr::eq(t, primary)))
        .collect()
}

pub fn run_predict(config: &Value) -> Result<Value> {
    let empty = json!({});
    let room = truthy_field(config, "room").unwrap_or(&empty);
    let Some(model) = RoomModel::from_room(room)? else { return user_error("The room has neither a 3D model nor dimensions") };
    let placed = placed(room);
    let (speakers, mics, primary) = (&placed.speakers, &placed.mics, placed.primary);

    let rt60 = predicted_rt60(&model);
    let rt60_low = low_rt60(config, &rt60);
    let modes = room_modes(&model)?;
    let listing = mode_listing(&modes, mics)?;

    let mut placement: Vec<Value> = Vec::new();
    let mut searches = Map::new();
    let mut triangles: Vec<Option<Value>> = Vec::new();
    if let Some(primary) = primary {
        placement.extend(listener_checks(primary, &model, Some(&modes))?);
    }
    let mut per_speaker = Map::new();
    for &s in speakers {
        let Some(target) = target_of(s, mics, primary) else { continue };
        per_speaker.insert(id_key(s), speaker_prediction(&model, &modes, s, target, rt60_low)?);
        placement.extend(aim_check(s, target));
    }
    let by_role = |role: &str| speakers.iter().copied().rfind(|s| role_of(s) == role);
    if let (Some(left), Some(right)) = (by_role("main-left"), by_role("main-right")) {
        placement.extend(symmetry_checks(left, right, &model)?);
        if let Some(primary) = primary {
            let (advice, triangle) = stereo_triangle(left, right, primary)?;
            placement.extend(advice);
            triangles.push(triangle);
        }
    }
    let subs: Vec<&Value> = speakers.iter().copied().filter(|s| role_of(s) == "sub").collect();
    if let Some(primary) = primary {
        let sources = bass_sources(&placed).iter().map(|s| vec(&s["position"])).collect::<Result<Vec<_>>>()?;
        if !sources.is_empty() {
            let (seat, advice) = seat_search(&model, &modes, &sources, primary, rt60_low)?;
            searches.insert("seat".into(), seat.unwrap_or(Value::Null));
            placement.extend(advice);
        }
        let seat = vec(&primary["position"])?;
        for &sub in &subs {
            let (result, advice) = sub_search(&model, &modes, sub, &[seat], rt60_low)?;
            searches.insert(format!("sub:{}", id_key(sub)), result.unwrap_or(Value::Null));
            placement.extend(advice);
        }
    }
    let rank = |p: &Value| match p["priority"].as_str() {
        Some("high") => 0,
        Some("medium") => 1,
        _ => 2,
    };
    placement.sort_by_key(rank);

    let mut result = json!({
        "room": {"name": room.get("name").cloned().unwrap_or(Value::Null), "model": model.summary(),
                 "volumeM3": round(model.volume, 1), "predictedRt60": rt60, "modesMethod": modes.method},
        "modes": listing,
        "speakers": per_speaker,
        "stereoTriangle": triangles.into_iter().next().flatten(),
        "predictedPositions": searches.into_iter().filter(|(_, v)| truthy(v)).collect::<Map<_, _>>(),
        "placement": placement,
        "note": "Predicted from the 3D model and materials only; measure to confirm.",
    });
    if let Some(primary) = primary {
        result["predictedBass"] = predicted_bass(&modes, speakers, mics, primary, rt60_low)?;
    }
    Ok(result)
}

/// Predicted low-frequency response of each speaker at the position it serves, relative to its median (the data
/// of a predicted-bass chart): {freqsHz, method, modeFreqsHz, series: [{speakerId, label, db}]}.
fn predicted_bass(modes: &Modes, speakers: &[&Value], mics: &[&Value], primary: &Value, rt60_low: f64) -> Result<Value> {
    let freqs = geomspace(BASS_PLOT_BAND.0, BASS_PLOT_BAND.1, BASS_POINTS);
    let mut series = Vec::new();
    for &s in speakers {
        let Some(target) = target_of(s, mics, Some(primary)) else { continue };
        let db = modes.response_db(vec(&s["position"])?, vec(&target["position"])?, &freqs, rt60_low);
        let centre = median(&db);
        let label = format!("{} at {}", text_of(s, "name"), text_of(target, "name"));
        series.push(json!({"speakerId": s.get("id").cloned().unwrap_or(Value::Null), "label": label,
                           "db": db.iter().map(|v| round(v - centre, 2)).collect::<Vec<_>>()}));
    }
    let mode_freqs: Vec<f64> = modes.freqs.iter().filter(|&&f| f <= BASS_PLOT_BAND.1).map(|&f| round(f, 1)).collect();
    Ok(json!({"freqsHz": freqs.iter().map(|f| round(*f, 2)).collect::<Vec<_>>(), "method": modes.method,
              "modeFreqsHz": mode_freqs, "series": series}))
}

/// A name as the Python's f-strings print it.
fn text_of(item: &Value, key: &str) -> String {
    match item.get(key) {
        Some(Value::String(s)) => s.clone(),
        Some(v) => v.to_string(),
        None => "None".into(),
    }
}
