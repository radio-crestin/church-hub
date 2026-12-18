//! `room-view`: what the app's room views draw. Every surface's absorption, the lowest modes' pressure over the floor
//! (a box's first length mode is a node across the middle and in phase opposition at the two ends), the bass spread
//! where there are speakers; without a ray tracer, no decay or per-speaker curves.

use room_acoustics::room_view::run_room_view;
use serde_json::{json, Value};

fn studio() -> Value {
    json!({"room": {
        "name": "Studio", "dimensions": {"width": 4.0, "length": 6.0, "height": 2.6},
        "speakers": [
            {"id": "l", "name": "Main L", "role": "main-left", "position": {"x": 1.2, "y": 0.6, "z": 1.3}, "aimDeg": 15},
            {"id": "r", "name": "Main R", "role": "main-right", "position": {"x": 2.8, "y": 0.6, "z": 1.3}, "aimDeg": -15}
        ],
        "micPositions": [{"id": "seat", "name": "Seat", "position": {"x": 2.0, "y": 2.4, "z": 1.2}, "primary": true}]
    }})
}

fn floats(v: &Value) -> Vec<f64> {
    v.as_array().unwrap().iter().map(|x| x.as_f64().unwrap()).collect()
}

#[test]
fn surfaces_and_floor_field() {
    let result = run_room_view(&studio()).unwrap();
    let view = &result["view"];
    let surfaces = view["surfaces"].as_array().unwrap();
    assert_eq!(surfaces.len(), 6);
    assert!(surfaces.iter().all(|s| s["absorption"].as_array().unwrap().len() == 6));

    let field = &view["field"];
    let points = field["points"].as_array().unwrap();
    assert!(points.len() > 500, "{} floor points", points.len());
    assert_eq!(field["z"].as_f64(), Some(1.2), "at the primary position's height");
    let modes = field["modes"].as_array().unwrap();
    assert!(modes.len() >= 8);
    for mode in modes {
        assert_eq!(mode["pressure"].as_array().unwrap().len(), points.len());
    }
    // The lowest mode of a 6 m long box: 28.6 Hz along y, a node across the middle, opposite phase at the ends.
    let first = &modes[0];
    assert!((first["freqHz"].as_f64().unwrap() - 28.6).abs() < 0.2, "{first}");
    let pressure = floats(&first["pressure"]);
    let at = |y: f64| {
        let i = points.iter().position(|p| (p[0].as_f64().unwrap() - 2.0).abs() < 0.1 && (p[1].as_f64().unwrap() - y).abs() < 0.1).unwrap();
        pressure[i]
    };
    assert!(at(0.1) * at(5.9) < -0.8, "ends in opposite phase: {} {}", at(0.1), at(5.9));
    assert!(at(3.0).abs() < 0.1, "a null across the middle: {}", at(3.0));
    assert_eq!(floats(&field["bassSpreadDb"]).len(), points.len());
}

#[test]
fn without_a_tracer_no_decay_or_speaker_curves() {
    let view = &run_room_view(&studio()).unwrap()["view"];
    assert_eq!(view["traced"], false);
    assert!(view["decay"].is_null());
    assert!(view["speakers"].as_object().unwrap().is_empty());
}
