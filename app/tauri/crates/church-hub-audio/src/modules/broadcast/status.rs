//! What `broadcast.status`, `insertParams`, `diagnose` and `solo` answer: read from the model, the mix thread's
//! atomics and its last published levels, never from the graph itself (the mix thread owns it).

use super::config::{BroadcastConfig, ChannelConfig, Follow, OFF_DB};
use super::detect::detector::DetectStatus;
use super::graph::InsertHandle;
use super::model::Model;
use super::node::Node;
use super::profile;
use super::run::shared::Shared;
use crate::protocol::Failure;
use church_hub_hostfx::dsp::to_db;
use serde_json::{json, Map, Value};
use std::sync::atomic::Ordering;
use std::time::Instant;

/// The voice isolator's `runsOn` meter values that mean it passes the voice through untouched.
const RUNS_ON_TOO_SLOW: f32 = 5.0;
const RUNS_ON_NO_MODEL: f32 = 1.0;
const RUNS_ON_UNAVAILABLE: f32 = 6.0;

pub fn stopped() -> Value {
    json!({ "running": false, "problem": null, "deviceId": null, "sampleRate": 0, "latencyMs": 0, "cards": [] })
}

pub fn live(
    model: &Model,
    shared: &Shared,
    device: &str,
    rate: u32,
    started: Instant,
    output: Value,
    heard: Option<DetectStatus>,
) -> Value {
    let heard = heard.unwrap_or_default();
    let levels = shared.levels();
    let loudness = shared.loudness();
    let (cpu, cpu_peak) = shared.cpu();
    let config = &model.config;
    let channels: Vec<Value> = config
        .channels
        .iter()
        .enumerate()
        .map(|(c, ch)| {
            let l = levels.channels.get(c).cloned().unwrap_or_default();
            json!({
                "name": ch.name,
                "card": ch.card,
                "source": ch.source,
                "follow": ch.follow,
                "consoleOpen": model.console_open(c),
                "profileAllows": profile::allows(model.active_profile(), &ch.name),
                "onAir": model.opens.get(c).copied().unwrap_or(false),
                "peakInDb": level_db(l.peak_in),
                "peakOutDb": level_db(l.peak_out),
            })
        })
        .collect();
    let bus = |node: Node, name: &str, peak: Option<&[f32; 2]>| {
        let [l, r] = peak.copied().unwrap_or_default();
        json!({ "node": node, "name": name, "peakOutDb": [level_db(l), level_db(r)] })
    };
    let mut buses: Vec<Value> = Vec::new();
    for (g, b) in config.groups.iter().enumerate() {
        buses.push(bus(
            Node::Group { index: g as u8 },
            &b.name,
            levels.groups.get(g),
        ));
    }
    for (f, b) in config.fx.iter().enumerate() {
        buses.push(bus(Node::Fx { index: f as u8 }, &b.name, levels.fx.get(f)));
    }
    buses.push(bus(Node::Master, &config.master.name, Some(&levels.master)));
    let play_length = shared.play_length.load(Ordering::Relaxed);
    json!({
        "running": true,
        "problem": null,
        "deviceId": device,
        "sampleRate": rate,
        "latencyMs": model.latency_frames() as f64 * 1000.0 / rate as f64,
        "uptimeS": started.elapsed().as_secs(),
        "health": {
            "cpu": cpu,
            "cpuPeak": cpu_peak,
            "slowBlocks": shared.slow_blocks.load(Ordering::Relaxed),
            "tapOverruns": shared.dropped_frames.load(Ordering::Relaxed),
            "missedBlocks": output["missedBlocks"].as_u64().unwrap_or(0),
        },
        "loudness": {
            "momentaryLufs": loudness.momentary_lufs,
            "shortTermLufs": loudness.short_term_lufs,
            "integratedLufs": loudness.integrated_lufs,
            "rangeLu": loudness.range_lu,
            "truePeakDbtp": loudness.true_peak_dbtp,
            "targetLufs": config.target_lufs,
        },
        "channels": channels,
        "buses": buses,
        "inserts": model.inserts.iter().map(|i| insert_status(config, i, rate)).collect::<Vec<_>>(),
        "content": {
            "enabled": config.detect.enabled,
            "mode": model.mode,
            "sinceMs": model.mode_since.elapsed().as_millis() as u64,
            "scores": heard.scores,
            "roomMusic": heard.room_music,
            "bestRoom": heard.best_room,
            "warmingUp": heard.warming_up,
        },
        "profile": model.profile_status(),
        "output": output,
        "playback": model.playing.as_ref().map(|name| json!({
            "name": name,
            "positionS": shared.play_position.load(Ordering::Relaxed) as f64 / rate as f64,
            "durationS": play_length as f64 / rate as f64,
            "open": config.channels.iter().zip(&model.opens).filter(|(_, o)| **o).map(|(c, _)| &c.name).collect::<Vec<_>>(),
        })),
        "solo": solo(model),
    })
}

pub fn solo(model: &Model) -> Value {
    let strips: Vec<String> = model
        .solo
        .iter()
        .map(|n| node_name(&model.config, *n))
        .collect();
    json!({ "strips": strips, "mode": if model.solo_afl { "afl" } else { "pfl" } })
}

fn insert_status(config: &BroadcastConfig, i: &InsertHandle, rate: u32) -> Value {
    let meters: Map<String, Value> = i
        .shared
        .meters()
        .map(|(id, v)| (id.to_string(), json!(v)))
        .collect();
    let runs_on = i
        .shared
        .meters()
        .find(|(id, _)| *id == "runsOn")
        .map(|(_, v)| v);
    let bypassed_by = match runs_on {
        Some(v) if v == RUNS_ON_TOO_SLOW => Some("tooSlow"),
        Some(v) if v == RUNS_ON_NO_MODEL || v == RUNS_ON_UNAVAILABLE => Some("noModel"),
        _ => None,
    };
    json!({
        "at": node_name(config, i.node),
        "node": i.node,
        "index": i.index,
        "id": i.id,
        "effect": i.effect,
        "bypass": i.shared.bypass.load(Ordering::Relaxed),
        "bypassedBy": bypassed_by,
        "cpu": i.shared.cpu(),
        "latencyMs": i.latency as f64 * 1000.0 / rate as f64,
        "meters": meters,
    })
}

pub fn insert_params(model: &Model, node: Node, insert: &str) -> Result<Value, Failure> {
    let handle = model
        .inserts
        .iter()
        .find(|i| i.node == node && i.id == insert)
        .ok_or_else(|| {
            Failure::bad_request(format!(
                "No insert {insert} on {}",
                node_name(&model.config, node)
            ))
        })?;
    let info = handle.info;
    let params = &handle.shared.params;
    let values: Vec<Value> = info
        .params
        .iter()
        .enumerate()
        .map(|(k, p)| {
            let mut v = serde_json::to_value(p).expect("ParamInfo serializes");
            v["value"] = json!(params.get(k));
            v
        })
        .collect();
    Ok(json!({
        "effect": handle.effect,
        "name": info.name,
        "notes": info.notes,
        "bypass": handle.shared.bypass.load(Ordering::Relaxed),
        "presets": info.presets,
        "params": values,
    }))
}

/// Why channel `c` is or isn't heard, step by step along its path. `input`: which input feeds a channel, in words.
pub fn diagnose(
    model: &Model,
    shared: &Shared,
    c: usize,
    input: impl Fn(&ChannelConfig) -> String,
) -> Result<Value, Failure> {
    let config = &model.config;
    let channel = config
        .channels
        .get(c)
        .ok_or_else(|| Failure::bad_request(format!("No channel {c}")))?;
    let levels = shared.levels();
    let l = levels.channels.get(c).cloned().unwrap_or_default();
    let strip = &channel.strip;
    let mut steps = vec![format!(
        "{}: peak {:.1} dB{}",
        input(channel),
        level_db(l.peak_in),
        if level_db(l.peak_in) <= f64::from(OFF_DB) {
            " (silent)"
        } else {
            ""
        }
    )];
    steps.push(match channel.follow {
        Follow::AlwaysOn => "Follows nothing: always on air".to_string(),
        Follow::AlwaysOff => "Follows nothing: always off air".to_string(),
        Follow::Console if channel.card != 0 => {
            "Follows the console, which doesn't have this card: always open".to_string()
        }
        Follow::Console => match model.console_open(c) {
            Some(true) => "Follows the console: open there".to_string(),
            Some(false) => "Follows the console: closed there (muted or fader down)".to_string(),
            None => "Follows the console: its state is unknown, so it's taken as open".to_string(),
        },
    });
    steps.push(match model.active_profile() {
        Some(p) if profile::allows(Some(p), &channel.name) => {
            format!("Profile {}: allows it", p.name)
        }
        Some(p) => format!("Profile {}: keeps it off air", p.name),
        None => "No profile in force".to_string(),
    });
    if model.playing.is_some() {
        steps
            .push("A recording plays into the mix: it decides which channels are open".to_string());
    }
    let node = Node::Channel { index: c as u16 };
    for i in model.inserts.iter().filter(|i| i.node == node) {
        let meters: Vec<String> = i
            .shared
            .meters()
            .map(|(id, v)| format!("{id} {v:.1}"))
            .collect();
        steps.push(format!(
            "Insert {} ({}): {}{}",
            i.id,
            i.effect,
            if i.shared.bypass.load(Ordering::Relaxed) {
                "bypassed"
            } else {
                "on"
            },
            if meters.is_empty() {
                String::new()
            } else {
                format!(", {}", meters.join(", "))
            }
        ));
    }
    steps.push(format!(
        "Trim {:+.1} dB, fader {}, pan {:+.2}{}",
        strip.trim_db,
        if strip.fader_db <= OFF_DB {
            "off".to_string()
        } else {
            format!("{:+.1} dB", strip.fader_db)
        },
        strip.pan,
        if strip.invert {
            ", polarity inverted"
        } else {
            ""
        }
    ));
    let on_air = model.opens.get(c).copied().unwrap_or(false);
    steps.push(format!(
        "{}: output peak {:.1} dB",
        if on_air { "On air" } else { "Off air" },
        level_db(l.peak_out)
    ));
    let group = config
        .groups
        .get(strip.group as usize)
        .map_or("?", |g| g.name.as_str());
    steps.push(format!(
        "Goes to group {group}, then {}",
        config.master.name
    ));
    Ok(json!({ "steps": steps }))
}

pub fn node_name(config: &BroadcastConfig, node: Node) -> String {
    match node {
        Node::Channel { index } => config.channels.get(index as usize).map(|c| c.name.clone()),
        Node::Group { index } => config.groups.get(index as usize).map(|b| b.name.clone()),
        Node::Fx { index } => config.fx.get(index as usize).map(|b| b.name.clone()),
        Node::Master => Some(config.master.name.clone()),
    }
    .unwrap_or_else(|| node.key())
}

/// A linear peak in dB, floored at the mix's "off".
fn level_db(peak: f32) -> f64 {
    f64::from(to_db(peak).max(OFF_DB))
}
