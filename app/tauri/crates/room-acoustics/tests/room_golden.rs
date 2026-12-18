//! The Rust room model against what the Python returns for the same rooms (tests/golden/data/room.json, written by the
//! Python reference): predict for a box, a split-level and a step room, the mode lists, reflection
//! paths, inside/clearances/nearby surfaces, RT60 from materials, measured-mode extrema/nulls/merging, SBIR and
//! early reflections.
//!
//! Tolerances: values the Python rounds must match exactly; unrounded geometry to 1e-9. Numerical room modes
//! match ARPACK to 1e-9 relative (both solve to near machine precision; the Lanczos runs differ). An eigenvector's
//! sign is arbitrary (ARPACK's random start decides it in the Python), so mode shapes compare up to one sign per
//! mode; numerical mode shapes are stored as float32, so they compare to 1e-5. Degenerate numerical modes (two at
//! one frequency, as in the box solved numerically) have no unique shape or label, so only their frequency is
//! compared.

mod common;

use room_acoustics::geometry::{ReflectionPath, RoomModel};
use room_acoustics::modes::{find_extrema, find_extrema_default, find_nulls, merge_room_modes, Extremum};
use room_acoustics::placement::{listener_checks, seat_search, sub_search};
use room_acoustics::predict::run_predict;
use room_acoustics::predicted_rt60::eyring_rt60;
use room_acoustics::reflections::{early_reflections, predicted_paths};
use room_acoustics::roommodes::{numerical_modes, predict_modes, Modes};
use room_acoustics::sbir::speaker_sbir;
use room_acoustics::vec3::Vec3;
use serde_json::{json, Value};
use std::sync::LazyLock;

static GOLDEN: LazyLock<Value> = LazyLock::new(|| {
    std::env::set_var("CHURCH_HUB_ROOM_MODES_CACHE", common::temp_dir("room-golden-modes"));
    common::golden("room.json")
});

/// Absolute tolerance for a number at `path` (relative for large magnitudes).
type Tolerance = fn(&str) -> f64;

fn strict(_: &str) -> f64 {
    1e-9
}

/// Compares JSON trees: same keys (in any order), same strings, numbers within tolerance.
fn assert_json(actual: &Value, expected: &Value, path: &str, tol: Tolerance) {
    match (actual, expected) {
        (Value::Object(a), Value::Object(e)) => {
            let mut a_keys: Vec<&String> = a.keys().collect();
            let mut e_keys: Vec<&String> = e.keys().collect();
            a_keys.sort();
            e_keys.sort();
            assert_eq!(a_keys, e_keys, "{path}: keys");
            for (k, v) in e {
                assert_json(&a[k], v, &format!("{path}.{k}"), tol);
            }
        }
        (Value::Array(a), Value::Array(e)) => {
            assert_eq!(a.len(), e.len(), "{path}: length\nactual {actual}\nexpected {expected}");
            for (i, (x, y)) in a.iter().zip(e).enumerate() {
                assert_json(x, y, &format!("{path}[{i}]"), tol);
            }
        }
        (Value::Number(_), Value::Number(_)) => {
            let (x, y) = (actual.as_f64().unwrap(), expected.as_f64().unwrap());
            let limit = tol(path) * y.abs().max(1.0);
            assert!((x - y).abs() <= limit, "{path}: {x} vs {y}");
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}

fn point(v: &Value) -> Vec3 {
    Vec3::from_json(v).unwrap()
}

fn floats(v: &Value) -> Vec<f64> {
    common::floats(v)
}

fn room(name: &str) -> &'static Value {
    &GOLDEN["rooms"][name]
}

fn model(name: &str) -> RoomModel {
    RoomModel::from_room(room(name)).unwrap().unwrap()
}

fn path_json(p: &ReflectionPath) -> Value {
    json!({"surfaces": p.surfaces, "order": p.order, "pathM": p.path_m, "extraPathM": p.extra_path_m,
           "points": p.points.iter().map(|v| v.to_array()).collect::<Vec<_>>(), "gain": p.gain,
           "departure": p.departure.to_array()})
}

// ---------- geometry ----------

fn check_geometry(name: &str) {
    let expected = &GOLDEN["geometry"][name];
    let model = model(name);
    assert_eq!(model.key, expected["key"].as_str().unwrap(), "{name}: geometry key (the mode cache's name)");
    assert_json(&json!(model.volume), &expected["volume"], "volume", strict);
    assert_json(&json!(model.surface_area), &expected["surfaceArea"], "surfaceArea", strict);
    assert_json(&model.summary(), &expected["summary"], "summary", strict);
    assert_json(&eyring_rt60(&model), &expected["predictedRt60"], "predictedRt60", strict);
    let points: Vec<Vec3> = expected["inside"]["points"].as_array().unwrap().iter().map(point).collect();
    assert_eq!(json!(model.inside(&points)), expected["inside"]["result"], "{name}: inside");
    for case in expected["clearances"].as_array().unwrap() {
        let c = model.clearances(point(&case["point"]));
        let entry = |c: &room_acoustics::geometry::Clearance| json!({"distanceM": c.distance_m, "surface": c.surface});
        let actual = json!({"left": entry(&c.left), "right": entry(&c.right), "front": entry(&c.front),
                            "back": entry(&c.back), "up": entry(&c.up)});
        assert_json(&actual, &case["result"], &format!("{name}.clearances"), strict);
    }
    for case in expected["nearby"].as_array().unwrap() {
        let actual: Vec<Value> = model
            .nearby_surfaces(point(&case["point"]), 343.0 / 120.0)
            .iter()
            .map(|n| json!({"surface": model.surfaces[n.surface].name, "distanceM": n.distance_m, "point": n.point.to_array()}))
            .collect();
        assert_json(&json!(actual), &case["result"], &format!("{name}.nearby"), strict);
    }
    for case in expected["paths"].as_array().unwrap() {
        let paths = model.reflection_paths(point(&case["source"]), point(&case["receiver"]), 2, 1000.0);
        let actual: Vec<Value> = paths.iter().map(path_json).collect();
        assert_json(&json!(actual), &case["result"], &format!("{name}.paths"), strict);
    }
}

#[test]
fn box_geometry_matches_python() {
    check_geometry("box");
}

#[test]
fn split_level_geometry_matches_python() {
    check_geometry("split");
}

#[test]
fn step_geometry_matches_python() {
    check_geometry("step");
}

#[test]
fn predicted_reflection_paths_match_python() {
    for name in ["box", "split", "step"] {
        let model = model(name);
        for case in GOLDEN["speakerPaths"][name].as_array().unwrap() {
            let speaker = room(name)["speakers"].as_array().unwrap().iter().find(|s| s["id"] == case["speakerId"]).unwrap();
            let mic = room(name)["micPositions"].as_array().unwrap().iter().find(|m| m["id"] == case["micId"]).unwrap();
            let paths = predicted_paths(&model, speaker, point(&mic["position"])).unwrap();
            let actual: Vec<Value> = paths
                .iter()
                .map(|p| {
                    let mut item = path_json(&p.path);
                    item["levelDb"] = json!(p.level_db);
                    item["delayMs"] = json!(p.delay_ms);
                    item
                })
                .collect();
            assert_json(&json!(actual), &case["result"], &format!("{name}.speakerPaths"), strict);
        }
    }
}

// ---------- modes ----------

/// The sign that best aligns an actual mode shape with the expected one.
fn alignment(actual: &[f64], expected: &[f64]) -> f64 {
    let dot: f64 = actual.iter().zip(expected).map(|(a, e)| a * e).sum();
    if dot < 0.0 {
        -1.0
    } else {
        1.0
    }
}

fn check_modes(modes: &Modes, expected: &Value, max_hz: Option<f64>, what: &str) {
    assert_eq!(modes.method, expected["method"].as_str().unwrap(), "{what}: method");
    let listing = modes.listing(max_hz);
    let expected_listing = expected["listing"].as_array().unwrap();
    assert_eq!(listing.len(), expected_listing.len(), "{what}: mode count");
    let numerical = modes.method.starts_with("numerical");
    // a degenerate mode (another at the same frequency) has no unique shape: any mix of the pair is as valid,
    // so only its frequency can match
    let degenerate = |i: usize| {
        numerical && (0..modes.len()).any(|j| j != i && (modes.freqs[j] / modes.freqs[i] - 1.0).abs() < 1e-6)
    };
    for (i, (a, e)) in listing.iter().zip(expected_listing).enumerate() {
        if degenerate(i) {
            assert_json(&a["freqHz"], &e["freqHz"], &format!("{what}.listing[{i}].freqHz"), strict);
        } else {
            assert_json(a, e, &format!("{what}.listing[{i}]"), strict);
        }
    }
    let probes: Vec<Vec3> = GOLDEN["probes"].as_array().unwrap().iter().map(point).collect();
    let actual: Vec<Vec<f64>> = probes.iter().map(|&p| modes.relative(p)).collect();
    let expected: Vec<Vec<f64>> = expected["relative"].as_array().unwrap().iter().map(floats).collect();
    for mode in (0..modes.len()).filter(|&m| !degenerate(m)) {
        let a: Vec<f64> = actual.iter().map(|row| row[mode]).collect();
        let e: Vec<f64> = expected.iter().map(|row| row[mode]).collect();
        let sign = if numerical { alignment(&a, &e) } else { 1.0 };
        for (x, y) in a.iter().zip(&e) {
            let tol = if numerical { 1e-5 } else { 1e-12 };
            assert!((sign * x - y).abs() <= tol, "{what}: mode {mode} shape {a:?} vs {e:?}");
        }
    }
}

#[test]
fn exact_box_modes_match_python() {
    check_modes(&predict_modes(&model("box"), 300.0).unwrap(), &GOLDEN["modes"]["box300"], None, "box300");
}

#[test]
fn numerical_split_level_modes_match_python() {
    let model = model("split");
    check_modes(&predict_modes(&model, 150.0).unwrap(), &GOLDEN["modes"]["split150"], None, "split150");
    check_modes(&predict_modes(&model, 200.0).unwrap(), &GOLDEN["modes"]["split200"], None, "split200");
}

#[test]
fn numerical_step_room_modes_match_python() {
    check_modes(&predict_modes(&model("step"), 150.0).unwrap(), &GOLDEN["modes"]["step150"], None, "step150");
}

#[test]
fn numerical_box_modes_match_python() {
    let dims = json!({"width": 3.0, "length": 4.5, "height": 2.4});
    let surfaces = room_acoustics::geometry::box_surfaces(&dims).unwrap();
    let model = RoomModel::new(&surfaces, None).unwrap();
    check_modes(&numerical_modes(&model, 120.0).unwrap(), &GOLDEN["modes"]["boxNumerical120"], None, "boxNumerical120");
}

// ---------- predict ----------

/// predict's output with each numerical mode's sign aligned to the Python's (atPositions are signed).
fn aligned_prediction(mut actual: Value, expected: &Value) -> Value {
    if !expected["room"]["modesMethod"].as_str().unwrap().starts_with("numerical") {
        return actual;
    }
    for (a, e) in actual["modes"].as_array_mut().unwrap().iter_mut().zip(expected["modes"].as_array().unwrap()) {
        let keys: Vec<String> = e["atPositions"].as_object().unwrap().keys().cloned().collect();
        let values = |v: &Value| keys.iter().map(|k| v["atPositions"][k].as_f64().unwrap()).collect::<Vec<_>>();
        if alignment(&values(a), &values(e)) < 0.0 {
            for k in &keys {
                let v = a["atPositions"][k].as_f64().unwrap();
                a["atPositions"][k] = json!(-v);
            }
        }
    }
    actual
}

/// Without a ray tracer the predicted RT60 is Eyring's, as the Python's was; the low-band RT60 the bass scores use is
/// pinned to the Python's all the same. `predictedBass` is this port's own (the data of the Python's plot).
fn check_predict(mut config: Value, expected: &Value, what: &str) {
    let eyring = &expected["room"]["predictedRt60"];
    if config.get("rt60").is_none() {
        config["rt60"] = eyring["bands"]["125"].clone();
    }
    let mut prediction = run_predict(&config).unwrap();
    let bass = prediction.as_object_mut().unwrap().shift_remove("predictedBass");
    if config["room"]["micPositions"].as_array().is_some_and(|m| !m.is_empty()) {
        let bass = bass.expect("predictedBass with a mic position");
        assert_eq!(bass["series"].as_array().unwrap().len(), expected["speakers"].as_object().unwrap().len(), "{what}: bass series");
    }
    let actual = aligned_prediction(prediction, expected);
    assert_json(&actual["room"]["predictedRt60"], eyring, &format!("{what}.room.predictedRt60"), strict);
    assert_json(&actual, expected, what, strict);
}

#[test]
fn predict_box_room_matches_python() {
    check_predict(json!({"room": room("box")}), &GOLDEN["predict"]["box"], "predict.box");
}

#[test]
fn predict_split_level_room_matches_python() {
    check_predict(json!({"room": room("split")}), &GOLDEN["predict"]["split"], "predict.split");
    check_predict(json!({"room": room("split"), "rt60": 0.5}), &GOLDEN["predictRt60"], "predict.split.rt60");
}

#[test]
fn predict_step_room_matches_python() {
    check_predict(json!({"room": room("step")}), &GOLDEN["predict"]["step"], "predict.step");
}

// ---------- measured modes, SBIR, reflections, placement ----------

fn extrema_json(extrema: &[Extremum]) -> Value {
    json!(extrema.iter().map(Extremum::to_json).collect::<Vec<_>>())
}

#[test]
fn measured_modes_nulls_and_sbir_match_python() {
    let r = &GOLDEN["responses"];
    let (grid, a, b, c) = (floats(&r["grid"]), floats(&r["a"]), floats(&r["b"]), floats(&r["c"]));
    let extrema_a = find_extrema_default(&grid, &a, 25.0, 300.0);
    let extrema_b = find_extrema_default(&grid, &b, 25.0, 300.0);
    assert_json(&extrema_json(&extrema_a), &r["extremaA"], "extremaA", strict);
    assert_json(&extrema_json(&extrema_b), &r["extremaB"], "extremaB", strict);
    assert_json(&extrema_json(&find_extrema(&grid, &a, 25.0, 300.0, 6.0, 8.0)), &r["extremaStrict"], "extremaStrict", strict);
    assert_json(&json!(find_nulls(&grid, &a, &[a.clone(), c.clone()], 250.0, (30.0, 18000.0))), &r["nulls"], "nulls", strict);
    assert_json(&json!(find_nulls(&grid, &a, std::slice::from_ref(&a), 250.0, (30.0, 18000.0))), &r["nullsSingle"], "nullsSingle", strict);
    let predicted = predict_modes(&model("split"), 150.0).unwrap().listing(None);
    let merged = merge_room_modes(&[("left".into(), extrema_a), ("right".into(), extrema_b)], &predicted);
    assert_json(&json!(merged), &r["merged"], "merged", strict);
    let sbir = speaker_sbir(Vec3::new(1.1, 0.5, 1.3), &model("split"), &grid, &a, (30.0, 18000.0));
    assert_json(&json!(sbir), &r["sbir"], "sbir", strict);
}

#[test]
fn early_reflections_match_python() {
    let case = &GOLDEN["reflections"];
    let model = model("box");
    let speaker = &room("box")["speakers"][0];
    let mic = point(&room("box")["micPositions"][0]["position"]);
    let peak = case["peakIndex"].as_u64().unwrap() as usize;
    let found = early_reflections(&floats(&case["ir"]), 48000.0, peak, Some(speaker), Some(mic), Some(&model), 8).unwrap();
    assert_json(&json!(found), &case["result"], "earlyReflections", strict);
}

#[test]
fn placement_matches_python() {
    let case = &GOLDEN["placement"];
    let surfaces = room_acoustics::geometry::box_surfaces(&json!({"width": 4.0, "length": 6.0, "height": 2.6})).unwrap();
    let model = RoomModel::new(&surfaces, None).unwrap();
    let modes = predict_modes(&model, 200.0).unwrap();
    let mic = json!({"id": "seat", "name": "Seat", "position": {"x": 2.0, "y": 3.0, "z": 1.2}});
    let sub = json!({"id": "sub", "name": "Sub", "role": "sub", "position": {"x": 0.4, "y": 0.4, "z": 0.3}});
    let seat = Vec3::new(2.0, 3.0, 1.2);
    assert_json(&json!(listener_checks(&mic, &model, Some(&modes)).unwrap()), &case["listener"], "listener", strict);
    let (result, advice) = seat_search(&model, &modes, &[Vec3::new(0.4, 0.4, 0.3)], &mic, 0.4).unwrap();
    assert_json(&json!([result, advice]), &case["seat"], "seat", strict);
    let (result, advice) = sub_search(&model, &modes, &sub, &[seat], 0.4).unwrap();
    assert_json(&json!([result, advice]), &case["sub"], "sub", strict);
}
