//! The room model tests of scripts/tests/test_room_acoustics.py, ported: split-level and sloped ceilings give the
//! right volume, inside test and clearances, reflection paths are blocked by a ceiling step, numerical modes
//! match the exact box and follow a split-level ceiling, a known mode and early reflections are found and
//! matched, a seat in a mode null is flagged, RT60 follows the materials, and predict works from the model alone.

mod common;

use room_acoustics::dsp::stats::argmax;
use room_acoustics::filters::apply_biquad;
use room_acoustics::geometry::{box_surfaces, RoomModel};
use room_acoustics::modes::{find_extrema_default, nearest_mode};
use room_acoustics::placement::{listener_checks, seat_search};
use room_acoustics::predict::run_predict;
use room_acoustics::predicted_rt60::predicted_rt60;
use room_acoustics::reflections::early_reflections;
use room_acoustics::roommodes::{box_modes, numerical_modes, predict_modes};
use room_acoustics::sbir::sbir_frequency;
use room_acoustics::spectrum::{log_grid, response_db};
use room_acoustics::util::SPEED_OF_SOUND;
use room_acoustics::vec3::Vec3;
use serde_json::{json, Value};
use std::collections::HashSet;

fn fixture_room(name: &str) -> Value {
    let text = std::fs::read_to_string(common::python_fixture(name)).unwrap();
    serde_json::from_str(&text).unwrap()
}

fn model_of(name: &str) -> RoomModel {
    RoomModel::from_room(&json!({"geometry": fixture_room(name)})).unwrap().unwrap()
}

/// Solved modes go to a fresh cache folder, so every run really solves.
fn use_temp_mode_cache() {
    static ONCE: std::sync::Once = std::sync::Once::new();
    ONCE.call_once(|| std::env::set_var("CHURCH_HUB_ROOM_MODES_CACHE", common::temp_dir("room-modes")));
}

fn approx(actual: f64, expected: f64, rel: f64) -> bool {
    (actual - expected).abs() <= rel * expected.abs()
}

#[test]
fn split_level_model_volume_and_surfaces() {
    let model = model_of("split-level-room.json");
    let expected = 4.2 * 2.2 * 2.4 + 4.2 * 1.4 * (2.4 + 3.3) / 2.0 + 4.2 * 2.4 * 3.6;
    assert!(approx(model.volume, expected, 1e-3));
    assert!(approx(model.enclosed_volume(), expected, 1e-3)); // divergence theorem over the compiled surfaces
    assert!(model.box_dimensions.is_none());
    let points = [Vec3::new(2.0, 5.0, 3.4), Vec3::new(2.0, 1.0, 2.5), Vec3::new(2.0, 2.9, 2.8)];
    assert_eq!(model.inside(&points), [true, false, true]);
    let clear = model.clearances(Vec3::new(1.0, 2.9, 1.2));
    assert!((clear.left.distance_m.unwrap() - 1.0).abs() < 1e-6);
    assert_eq!(clear.left.surface.as_deref(), Some("left wall"));
    assert_eq!(clear.up.surface.as_deref(), Some("sloped ceiling"));
    assert!((clear.up.distance_m.unwrap() - (2.4 + 0.7 / 1.4 * 0.9 - 1.2)).abs() <= 0.01);
}

fn surface_sets(model: &RoomModel, a: Vec3, b: Vec3) -> HashSet<Vec<String>> {
    model.reflection_paths(a, b, 2, 1000.0).into_iter().map(|p| p.surfaces).collect()
}

fn names(list: &[&str]) -> Vec<String> {
    list.iter().map(|s| s.to_string()).collect()
}

#[test]
fn blocked_paths_are_dropped_behind_a_ceiling_step() {
    let model = model_of("step-room.json");
    let (under_low, under_high) = (Vec3::new(2.0, 2.8, 2.2), Vec3::new(2.0, 4.0, 2.2));
    // the leg up to the high ceiling would pass through the step
    assert!(!surface_sets(&model, under_low, under_high).contains(&names(&["high ceiling"])));
    let open = surface_sets(&model, Vec3::new(2.0, 3.6, 2.2), under_high);
    assert!(open.contains(&names(&["high ceiling"])) && open.contains(&names(&["floor"])));
    // both points are behind its face
    assert!(!open.contains(&names(&["step between low ceiling and high ceiling"])));
}

#[test]
fn numerical_modes_match_the_exact_box_and_follow_a_split_level_ceiling() {
    use_temp_mode_cache();
    let dims = json!({"width": 3.0, "length": 4.5, "height": 2.4});
    let exact = box_modes([3.0, 4.5, 2.4], 120.0);
    let box_model = RoomModel::new(&box_surfaces(&dims).unwrap(), None).unwrap();
    let grid = numerical_modes(&box_model, 120.0).unwrap();
    for f in &exact.freqs[..8] {
        let nearest = grid.freqs.iter().map(|g| (g - f).abs()).fold(f64::INFINITY, f64::min);
        assert!(nearest / f < 0.01, "{f} Hz: nearest numerical mode {nearest} Hz away");
    }
    let split = predict_modes(&model_of("split-level-room.json"), 120.0).unwrap();
    assert!(split.method.starts_with("numerical"));
    let listing = split.listing(None);
    let first = &listing[0];
    // 6 m length: unchanged by the ceiling
    assert!(approx(first["freqHz"].as_f64().unwrap(), SPEED_OF_SOUND / 12.0, 0.04));
    assert_eq!(first["axis"], "length");
    let heights: Vec<f64> =
        listing.iter().filter(|m| m["axis"] == "height").map(|m| m["freqHz"].as_f64().unwrap()).collect();
    assert!(!heights.is_empty());
    assert!(SPEED_OF_SOUND / (2.0 * 3.6) * 0.9 < heights[0] && heights[0] < SPEED_OF_SOUND / (2.0 * 2.4));
}

const FS: u32 = 48000;

fn impulse(delay_ms: f64, amplitude: f64, length_s: f64) -> Vec<f64> {
    let mut h = vec![0.0; (length_s * FS as f64) as usize];
    common::add_impulse(&mut h, delay_ms / 1000.0 * FS as f64, amplitude);
    h
}

fn add(a: Vec<f64>, b: Vec<f64>) -> Vec<f64> {
    a.iter().zip(&b).map(|(x, y)| x + y).collect()
}

fn peak_index(h: &[f64]) -> usize {
    let abs: Vec<f64> = h.iter().map(|v| v.abs()).collect();
    argmax(&abs)
}

#[test]
fn a_known_mode_is_found_and_matched_to_the_right_axial_mode() {
    let length = SPEED_OF_SOUND / (2.0 * 45.0);
    let h = apply_biquad(&impulse(5.0, 1.0, 1.0), "PEQ", 45.0, 10.0, 6.0, FS as f64).unwrap();
    let grid = log_grid(20.0, 300.0, 24);
    let response = response_db(&h, FS, &grid, 24.0);
    let peaks: Vec<_> = find_extrema_default(&grid, &response, 20.0, 300.0).into_iter().filter(|m| m.kind == "peak").collect();
    let strongest = peaks.iter().max_by(|a, b| a.gain_db.total_cmp(&b.gain_db)).unwrap();
    assert!(approx(strongest.freq_hz, 45.0, 0.04));
    assert!(strongest.gain_db > 6.0);
    let mode = nearest_mode(strongest.freq_hz, &box_modes([3.1, length, 2.5], 300.0).listing(None), 1.0 / 6.0, None).unwrap();
    assert_eq!((mode["axis"].as_str(), mode["order"].as_i64()), (Some("length"), Some(1)));
}

#[test]
fn early_reflection_is_matched_to_the_wall_that_caused_it() {
    let model = RoomModel::new(&box_surfaces(&json!({"length": 6.0, "width": 4.0, "height": 2.7})).unwrap(), None).unwrap();
    let speaker = json!({"role": "main-left", "position": {"x": 1.0, "y": 1.0, "z": 1.2}});
    let mic = Vec3::new(2.0, 3.0, 1.2);
    let direct_m = 1f64.hypot(2.0);
    let left_wall_m = (1.0f64 + 2.0).hypot(2.0); // image source mirrored in x = 0
    let h = add(impulse(1000.0 * direct_m / SPEED_OF_SOUND, 1.0, 0.5), impulse(1000.0 * left_wall_m / SPEED_OF_SOUND, 0.5, 0.5));
    let found = early_reflections(&h, FS as f64, peak_index(&h), Some(&speaker), Some(mic), Some(&model), 8).unwrap();
    assert_eq!(found[0]["surface"], "left wall");
    assert!((found[0]["extraPathM"].as_f64().unwrap() - (left_wall_m - direct_m)).abs() <= 0.05);
    assert!((found[0]["levelDb"].as_f64().unwrap() + 6.0).abs() <= 1.0);
}

#[test]
fn reflection_from_a_sloped_ceiling_is_matched_to_it() {
    let model = model_of("split-level-room.json");
    let speaker = json!({"role": "monitor", "position": {"x": 2.1, "y": 2.8, "z": 1.0}, "aimDeg": 0, "tiltDeg": 30});
    let mic = Vec3::new(2.1, 3.8, 1.0);
    // the slope rises 0.9 m over 1.4 m
    let normal = Vec3::new(0.0, 0.9, -1.4) / 0.9f64.hypot(1.4);
    let src = Vec3::new(2.1, 2.8, 1.0);
    let image = src - 2.0 * normal.dot(src - Vec3::new(0.0, 2.2, 2.4)) * normal;
    let (direct_m, ceiling_m) = (1.0, (image - mic).norm());
    let h = add(impulse(1000.0 * direct_m / SPEED_OF_SOUND, 1.0, 0.5), impulse(1000.0 * ceiling_m / SPEED_OF_SOUND, 0.4, 0.5));
    let found = early_reflections(&h, FS as f64, peak_index(&h), Some(&speaker), Some(mic), Some(&model), 8).unwrap();
    assert_eq!(found[0]["surface"], "sloped ceiling");
    assert!((found[0]["extraPathM"].as_f64().unwrap() - (ceiling_m - direct_m)).abs() <= 0.05);
    let point = &found[0]["reflectionPoint"];
    let (y, z) = (point["y"].as_f64().unwrap(), point["z"].as_f64().unwrap());
    assert!(2.2 < y && y < 3.6 && 2.4 < z && z < 3.3);
}

#[test]
fn seat_in_a_mode_null_is_flagged_and_a_better_seat_is_predicted() {
    let model = RoomModel::new(&box_surfaces(&json!({"width": 4.0, "length": 6.0, "height": 2.6})).unwrap(), None).unwrap();
    let modes = predict_modes(&model, 200.0).unwrap();
    let mic = json!({"id": "seat", "name": "Seat", "position": {"x": 2.0, "y": 3.0, "z": 1.2}});
    let advice = listener_checks(&mic, &model, Some(&modes)).unwrap();
    let messages: Vec<&str> = advice.iter().map(|a| a["message"].as_str().unwrap()).collect();
    let messages = messages.join(" ");
    assert!(messages.contains("null of") && messages.contains("length mode 1"), "{messages}");
    let (result, _advice) = seat_search(&model, &modes, &[Vec3::new(0.4, 0.4, 0.3)], &mic, 0.4).unwrap();
    let result = result.unwrap();
    assert!(result["bestSpreadDb"].as_f64().unwrap() < result["currentSpreadDb"].as_f64().unwrap());
    assert!((result["best"]["x"].as_f64().unwrap() - 2.0).abs() <= 0.03);
}

#[test]
fn predicted_rt60_from_materials() {
    let dims = json!({"width": 4.0, "length": 5.0, "height": 2.5});
    let hard = RoomModel::new(&box_surfaces(&dims).unwrap(), None).unwrap();
    let mut soft_surfaces = box_surfaces(&dims).unwrap();
    for s in &mut soft_surfaces {
        s["material"] = json!(match s["kind"].as_str() {
            Some("wall") => "acoustic panel",
            Some("floor") => "carpet",
            _ => "drywall",
        });
    }
    let soft = RoomModel::new(&soft_surfaces, None).unwrap();
    let mid = |m: &RoomModel| predicted_rt60(m)["mid"].as_f64().unwrap();
    assert!(mid(&soft) < 0.5 * mid(&hard));
    assert!(predicted_rt60(&hard)["note"].as_str().unwrap().contains("no material"));
}

#[test]
fn sbir_quarter_wave_frequency() {
    assert!((sbir_frequency(0.5) - 171.5).abs() < 1e-9);
}

#[test]
fn predictions_from_the_model_alone() {
    use_temp_mode_cache();
    let room = json!({"name": "Attic studio", "geometry": fixture_room("split-level-room.json"),
        "speakers": [
            {"id": "left", "name": "Main L", "role": "main-left", "position": {"x": 1.1, "y": 0.5, "z": 1.3}, "aimDeg": 20},
            {"id": "right", "name": "Main R", "role": "main-right", "position": {"x": 3.1, "y": 0.5, "z": 1.3}, "aimDeg": -20},
            {"id": "sub", "name": "Sub", "role": "sub", "position": {"x": 0.5, "y": 0.4, "z": 0.3}},
            {"id": "wedge", "name": "Wedge", "role": "monitor", "servesPositionId": "performer",
             "position": {"x": 2.1, "y": 4.4, "z": 0.3}, "aimDeg": 0, "tiltDeg": 10}],
        "micPositions": [{"id": "mix", "name": "Mix seat", "position": {"x": 2.1, "y": 2.4, "z": 1.2}, "primary": true},
                         {"id": "performer", "name": "Performer", "position": {"x": 2.1, "y": 5.3, "z": 1.6}}]});
    let result = run_predict(&json!({"room": room})).unwrap();
    assert_eq!(result["speakers"]["wedge"]["targetMicPositionId"], "performer");
    let placement = result["placement"].as_array().unwrap();
    assert!(placement.iter().any(|p| p["message"].as_str().unwrap().contains("tilt it") && p["speakerId"] == "wedge"));
    let reflected: Vec<&str> =
        result["speakers"]["left"]["reflections"].as_array().unwrap().iter().map(|r| r["surface"].as_str().unwrap()).collect();
    assert!(reflected.contains(&"desk") || reflected.contains(&"floor"));
    let at: Vec<&String> = result["modes"][0]["atPositions"].as_object().unwrap().keys().collect();
    assert_eq!(at, ["mix", "performer"]);
    assert!(result["predictedPositions"].get("sub:sub").is_some());
    let bass = &result["predictedBass"];
    assert_eq!(bass["series"].as_array().unwrap().len(), 4);
    assert_eq!(bass["series"][0]["db"].as_array().unwrap().len(), bass["freqsHz"].as_array().unwrap().len());
}

/// util::round is Python's round(): the exact binary value, halves to even.
#[test]
fn rounding_matches_python() {
    use room_acoustics::util::round;
    assert_eq!(round(2.675, 2), 2.67); // 2.67499999...
    assert_eq!(round(0.125, 2), 0.12); // an exact half: to even
    assert_eq!(round(0.375, 2), 0.38);
    assert_eq!(round(2.5, 0), 2.0);
    assert_eq!(round(-1.005, 2), -1.0);
    assert_eq!(round(171.45, 1), 171.4); // 171.44999...
}

#[test]
fn a_room_past_100_m_is_a_user_error_and_a_large_box_lists_a_bounded_number_of_modes() {
    let huge = json!({"dimensions": {"width": 1000.0, "length": 20.0, "height": 8.0}});
    let error = RoomModel::from_room(&huge).err().expect("refused");
    assert!(error.downcast_ref::<room_acoustics::UserError>().is_some(), "{error}");
    assert!(error.to_string().contains("at most 100 m"), "{error}");
    let hall = box_modes([100.0, 100.0, 30.0], 300.0);
    assert!(hall.len() < 30_000, "{} modes", hall.len());
    assert!(hall.freqs.iter().all(|f| *f <= 300.0));
}
