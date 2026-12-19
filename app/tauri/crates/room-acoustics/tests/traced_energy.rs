//! The ray-traced energy's plumbing without a tracer: every trace is None, so predictions keep Eyring's RT60; the
//! histogram's Schroeder fit reads a decay's RT60 back; surfaces triangulate whole for a tracer's mesh.

use room_acoustics::geometry::{box_surfaces, RoomModel};
use room_acoustics::predicted_rt60::predicted_rt60;
use room_acoustics::traced_energy::{reflected_energy, reverberant_energy, EnergyHistogram, AVAILABLE, BIN_S};
use room_acoustics::vec3::Vec3;
use serde_json::json;

#[test]
fn without_a_tracer_nothing_is_traced_and_the_rt60_is_eyrings() {
    const { assert!(!AVAILABLE) };
    let model = RoomModel::new(&box_surfaces(&json!({"width": 4.0, "length": 5.0, "height": 2.6})).unwrap(), None).unwrap();
    let (a, b) = (Vec3::new(2.0, 0.8, 1.2), Vec3::new(2.0, 3.5, 1.2));
    assert!(reflected_energy(&model, a, b, 1.0).unwrap().is_none());
    assert!(reverberant_energy(&model, &[a, b], 1.0).unwrap().is_none());
    assert_eq!(predicted_rt60(&model)["method"], "Eyring, from materials");
}

#[test]
fn schroeder_fit_reads_an_exponential_decay() {
    // Energy falling 60 dB in 0.5 s in every band.
    let bins = (0..200).map(|i| [10f64.powf(-6.0 * i as f64 * BIN_S / 0.5); 6]).collect();
    let rt60 = EnergyHistogram { bins }.rt60();
    assert!(rt60.iter().all(|rt| (rt.unwrap() - 0.5).abs() < 0.01), "{rt60:?}");
}

#[test]
fn surfaces_are_triangulated_whole() {
    let l_shape = json!({"name": "floor", "points": [
        {"x": 0, "y": 0, "z": 0}, {"x": 4, "y": 0, "z": 0}, {"x": 4, "y": 2, "z": 0},
        {"x": 2, "y": 2, "z": 0}, {"x": 2, "y": 5, "z": 0}, {"x": 0, "y": 5, "z": 0}]});
    let surface = room_acoustics::geometry::Surface::new(&l_shape).unwrap();
    let triangles = surface.triangles();
    assert_eq!(triangles.len(), 4);
    let area: f64 = triangles
        .iter()
        .map(|t| {
            let [a, b, c] = t.map(|i| surface.points[i]);
            (b - a).cross(c - a).norm() / 2.0
        })
        .sum();
    assert!((area - 14.0).abs() < 1e-9, "area {area}");
}
