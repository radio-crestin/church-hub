//! The `broadcast.meters` event: peaks (linear, since the last event) of every channel and bus, each insert's
//! meters (gain reduction…), and the master's loudness.

use super::super::graph::Graph;
use super::super::run::shared::{Levels, Loudness};
use serde_json::{json, Map, Value};

pub fn meters_event(
    graph: &Graph,
    levels: &Levels,
    loudness: &Loudness,
    dropped_frames: u64,
) -> Value {
    let inserts: Vec<Value> = graph
        .inserts()
        .into_iter()
        .map(|i| {
            let meters: Map<String, Value> = i
                .shared
                .meters()
                .map(|(id, v)| (id.to_string(), json!(v)))
                .collect();
            let mut entry = json!({ "node": i.node, "insert": i.id, "meters": meters });
            if let Some(reduction) = i
                .shared
                .meters()
                .find(|(id, _)| *id == "reduction")
                .map(|(_, v)| v)
            {
                entry["reduction"] = json!(reduction.max(0.0));
            }
            entry
        })
        .collect();
    json!({
        "channels": levels.channels.iter().map(|c| json!({ "in": c.peak_in, "out": c.peak_out, "onAir": c.on_air })).collect::<Vec<_>>(),
        "groups": levels.groups,
        "fx": levels.fx,
        "master": levels.master,
        "inserts": inserts,
        "loudness": {
            "m": loudness.momentary_lufs,
            "s": loudness.short_term_lufs,
            "i": loudness.integrated_lufs,
            "lra": loudness.range_lu,
            "tp": loudness.true_peak_dbtp,
        },
        "droppedFrames": dropped_frames,
    })
}
