//! What `broadcast.status` and `broadcast.state` say of the cards, and `broadcast.diagnose` of a channel's.

use super::super::config::ChannelConfig;
use super::super::model::Model;
use super::Cards;
use crate::engine::Engine;
use audio_io::StreamOptions;
use serde_json::{json, Value};

/// How long the sound that reaches a card takes to its stream, in ms, as the host says.
fn input_ms(engine: &Engine, device: &str) -> f64 {
    let input = StreamOptions {
        output: false,
        ..Default::default()
    };
    engine.stream(device, &input).map_or(0.0, |stream| {
        f64::from(stream.latency().input_frames) * 1_000.0 / f64::from(stream.info.sample_rate)
    })
}

impl Cards {
    /// Every card of the mix, the master (with `inputs` inputs) first. `ppm`: how much faster than the master's its
    /// clock runs; `latencyMs`: from the moment sound reaches the card until the mix takes it.
    pub fn rows(&self, model: &Model, engine: &Engine, inputs: usize) -> Value {
        let master = json!({
            "deviceId": self.master,
            "state": "running",
            "inputs": inputs,
            "sampleRate": self.rate,
            "ppm": 0.0,
            "latencyMs": input_ms(engine, &self.master),
            "underruns": 0,
            "error": null,
        });
        let extra = model.layout.keys().into_iter().map(|key| {
            let Some(card) = key.and_then(|key| self.get(key)) else {
                return json!({
                    "deviceId": null, "state": "missing", "inputs": 0, "sampleRate": 0,
                    "ppm": 0.0, "latencyMs": 0.0, "underruns": 0, "error": null,
                });
            };
            let running = card.running();
            json!({
                "deviceId": card.device,
                "state": if running.is_some() { "running" } else { "lost" },
                "inputs": card.inputs,
                "sampleRate": card.sample_rate,
                "ppm": running.map_or(0.0, |r| r.stats.ppm()),
                "latencyMs": running
                    .map_or(0.0, |r| input_ms(engine, &card.device) + r.stats.hold_s() * 1_000.0),
                "underruns": card.underruns(),
                "error": card.error(&model.config, &model.layout),
            })
        });
        Value::Array(std::iter::once(master).chain(extra).collect())
    }

    /// Which input feeds a channel, in words, and what is wrong with its card.
    pub fn input_of(&self, model: &Model, channel: &ChannelConfig) -> String {
        let source = channel.source;
        if channel.card == 0 {
            return format!("Input {source} of the card");
        }
        let key = model
            .layout
            .keys()
            .get(usize::from(channel.card) - 1)
            .copied();
        match key.flatten().and_then(|key| self.get(key)) {
            None => format!("Input {source} of a card that isn't there"),
            Some(card) => match card.error(&model.config, &model.layout) {
                None => format!("Input {source} of {}", card.name),
                Some(error) => format!("Input {source} of {} ({error})", card.name),
            },
        }
    }
}
