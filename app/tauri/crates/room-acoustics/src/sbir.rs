//! Speaker-boundary interference: quarter-wave cancellation from the surfaces nearest each speaker.

use crate::geometry::RoomModel;
use crate::modes::baseline_db;
use crate::util::{round, SPEED_OF_SOUND};
use crate::vec3::Vec3;
use serde_json::{json, Value};

pub const MIN_HZ: f64 = 30.0;
pub const MAX_HZ: f64 = 500.0;
pub const DIP_THRESHOLD_DB: f64 = 3.0;

pub fn sbir_frequency(distance_m: f64) -> f64 {
    SPEED_OF_SOUND / (4.0 * distance_m)
}

pub fn distance_for_frequency(freq_hz: f64) -> f64 {
    SPEED_OF_SOUND / (4.0 * freq_hz)
}

/// (depth dB below the running baseline, frequency of the lowest point) near freq_hz (search_oct: 1/3 in the Python).
pub fn dip_depth(grid: &[f64], magnitude_db: &[f64], freq_hz: f64, search_oct: f64) -> (f64, Option<f64>) {
    let (lo, hi) = (freq_hz * 2f64.powf(-search_oct), freq_hz * 2f64.powf(search_oct));
    let window: Vec<usize> = (0..grid.len()).filter(|&i| grid[i] >= lo && grid[i] <= hi).collect();
    if window.is_empty() {
        return (0.0, None);
    }
    let baseline = baseline_db(grid, magnitude_db, 1.0);
    let deviation = |i: usize| magnitude_db[i] - baseline[i];
    let lowest = window.iter().copied().reduce(|best, i| if deviation(i) < deviation(best) { i } else { best });
    let i = lowest.unwrap_or(window[0]);
    (-deviation(i), Some(grid[i]))
}

/// Every surface within quarter-wave reach of the speaker (walls, sloped ceiling sections, a desk...):
/// [{boundary, surfaceKind, distanceM, point, freqHz, inSpeakerRange, dipFound, dipDb, measuredDipHz}] by frequency.
pub fn speaker_sbir(position: Vec3, model: &RoomModel, grid: &[f64], magnitude_db: &[f64], passband: (f64, f64)) -> Vec<Value> {
    let (lo, hi) = passband;
    let mut items: Vec<(f64, Value)> = Vec::new();
    for near in model.nearby_surfaces(position, distance_for_frequency(MIN_HZ)) {
        let distance = near.distance_m;
        let freq = sbir_frequency(distance);
        if !(MIN_HZ..=MAX_HZ).contains(&freq) {
            continue;
        }
        let in_band = lo <= freq && freq <= hi;
        let (depth, at) = if in_band { dip_depth(grid, magnitude_db, freq, 1.0 / 3.0) } else { (0.0, None) };
        let surface = &model.surfaces[near.surface];
        let item = json!({
            "boundary": surface.name,
            "surfaceKind": surface.kind,
            "distanceM": round(distance, 2),
            "point": near.point.as_point(),
            "freqHz": round(freq, 1),
            "inSpeakerRange": in_band,
            "dipFound": in_band && depth >= DIP_THRESHOLD_DB,
            "dipDb": if in_band { json!(round(depth, 1)) } else { Value::Null },
            "measuredDipHz": at.filter(|&f| f != 0.0).map(|f| round(f, 1)),
        });
        items.push((freq, item));
    }
    items.sort_by(|a, b| round(a.0, 1).total_cmp(&round(b.0, 1)));
    items.into_iter().map(|(_, item)| item).collect()
}
