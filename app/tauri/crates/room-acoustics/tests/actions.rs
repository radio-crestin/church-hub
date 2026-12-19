//! The actions a host serves by name: dispatch, request errors as UserErrors, and the PEQ ones (designPeq fits what
//! analyze suggests; eqResponse is what the bands do together).

use room_acoustics::spectrum::log_grid;
use room_acoustics::{handle, handle_cancellable, UserError, ACTIONS};
use std::sync::atomic::AtomicBool;
use std::sync::Arc;
use serde_json::{json, Value};

fn user_error(result: room_acoustics::Result<Value>) -> String {
    let error = result.unwrap_err();
    assert!(error.downcast_ref::<UserError>().is_some(), "not a UserError: {error}");
    error.to_string()
}

/// A response with a +6 dB bump around 100 Hz on a flat 0 dB.
fn bumped() -> (Vec<f64>, Vec<f64>) {
    let freqs = log_grid(20.0, 20000.0, 24);
    let db = freqs.iter().map(|f: &f64| 6.0 * (-((f / 100.0).log2() / 0.25).powi(2)).exp()).collect();
    (freqs, db)
}

#[test]
fn unknown_actions_and_non_objects_are_user_errors() {
    assert!(user_error(handle("mix", &json!({}))).contains("No action mix"));
    for action in ["predict", "roomView", "analyze", "analyzeAudio"] {
        assert!(ACTIONS.contains(&action));
        assert!(user_error(handle(action, &json!([1, 2]))).contains("JSON object"), "{action}");
    }
    assert!(user_error(handle("predict", &json!({"room": {"name": "Empty"}}))).contains("neither a 3D model nor dimensions"));
    assert!(user_error(handle("analyze", &json!({"captures": []}))).contains("captures is empty"));
}

#[test]
fn predict_through_handle() {
    let room = json!({"room": {"dimensions": {"width": 4.0, "length": 6.0, "height": 2.6},
        "speakers": [{"id": "l", "name": "L", "role": "main-left", "position": {"x": 1.2, "y": 0.6, "z": 1.3}}],
        "micPositions": [{"id": "seat", "name": "Seat", "position": {"x": 2.0, "y": 2.4, "z": 1.2}}]}});
    let result = handle("predict", &room).unwrap();
    assert_eq!(result["speakers"]["l"]["targetMicPositionId"], "seat");
    assert_eq!(result["room"]["predictedRt60"]["method"], "Eyring, from materials");
    assert!(!result["modes"].as_array().unwrap().is_empty());
}

#[test]
fn design_peq_cuts_a_bump_and_eq_response_shows_it_flattened() {
    let (freqs, db) = bumped();
    let peq = handle("designPeq", &json!({"freqsHz": freqs, "magnitudeDb": db, "maxBands": 2})).unwrap();
    let bands = peq["bands"].as_array().unwrap();
    assert!(!bands.is_empty() && bands.len() <= 2, "{peq}");
    let cut = &bands[0];
    assert!(cut["gainDb"].as_f64().unwrap() < -3.0 && (cut["freqHz"].as_f64().unwrap() / 100.0).log2().abs() < 0.3, "{cut}");
    assert!(peq["rmsErrorAfterDb"].as_f64().unwrap() < peq["rmsErrorBeforeDb"].as_f64().unwrap());

    let response = handle("eqResponse", &json!({"bands": bands, "freqsHz": freqs})).unwrap();
    let eq: Vec<f64> = response["db"].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).collect();
    let worst = db.iter().zip(&eq).map(|(d, e)| (d + e).abs()).fold(0.0, f64::max);
    assert!(worst < 2.0, "the bump left within 2 dB, not {worst}");
}

#[test]
fn peq_requests_are_checked() {
    let (freqs, db) = bumped();
    assert!(user_error(handle("designPeq", &json!({"freqsHz": [100.0, 200.0], "magnitudeDb": [0.0, 0.0]}))).contains("at least"));
    assert!(user_error(handle("designPeq", &json!({"freqsHz": freqs, "magnitudeDb": db, "sampleRate": 10}))).contains("audio rate"));
    assert!(user_error(handle("designPeq", &json!({"freqsHz": freqs, "magnitudeDb": db, "colour": "red"}))).contains("unknown field"));
    assert!(user_error(handle("eqResponse", &json!({"bands": [{"type": "PEQ", "freqHz": 100, "gainDb": -3}]}))).contains("q"));
    assert!(user_error(handle("eqResponse", &json!({"bands": [{"type": "PEQ", "freqHz": 30000, "gainDb": -3, "q": 1}]}))).contains("half"));
}

#[test]
fn a_cancelled_analysis_stops() {
    let request = json!({"captures": [{"speakerId": "l", "micPositionId": "seat", "ir": vec![0.0; 4800], "sampleRate": 48000}]});
    let error = handle_cancellable("analyze", &request, Arc::new(AtomicBool::new(true))).unwrap_err();
    assert!(error.downcast_ref::<UserError>().is_none());
    assert!(error.to_string().contains("cancelled"), "{error}");
}
