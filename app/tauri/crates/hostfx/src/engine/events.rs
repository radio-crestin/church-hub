//! The events the engine sends the server, id-less `{event, …}` lines from the daemon: the engine's state when
//! it changes, the meters while they're on screen, a scan's end, and an effect whose output broke. (Installed
//! plug-ins' states and crashes: `plugins.rs`.)

use super::{Engine, State};
use serde_json::{json, Value};
use std::sync::Arc;

/// Sends one event: its name (`fx.state`) and its fields (a JSON object).
pub type Emit = Arc<dyn Fn(&str, Value) + Send + Sync>;

impl Engine {
    pub(super) fn state(&self) -> State {
        match (&self.attached, &self.problem) {
            (Some(_), _) => State::Running,
            (None, Some(_)) if self.wanted() => State::Error,
            (None, _) if self.wanted() => State::Starting,
            _ => State::Stopped,
        }
    }

    /// `fx.state` when the engine starts, stops or fails.
    pub(super) fn say_state(&mut self) {
        let state = self.state();
        if self.last_state == Some(state) {
            return;
        }
        self.last_state = Some(state);
        let device = self.attached.as_ref().map(|a| json!({ "id": a.device, "sampleRate": a.sample_rate, "bufferFrames": a.buffer_frames }));
        (self.emit)("fx.state", json!({ "state": state, "device": device, "message": self.problem }));
    }

    /// `fx.scanDone` when a plug-in scan ends, with what it found.
    pub(super) fn say_scan(&mut self) {
        let scanning = self.catalog.scanning();
        if self.scanning && !scanning {
            let view = self.catalog.view();
            (self.emit)("fx.scanDone", json!({ "plugins": view.plugins.len(), "blocked": view.blocked.len() }));
        }
        self.scanning = scanning;
    }

    /// `fx.effectFault` for each effect whose output went NaN or infinite since the last tick: the audio thread
    /// silenced those samples and reset the effect (`EffectShared::faults`).
    pub(super) fn say_faults(&mut self) {
        let mut events = Vec::new();
        for slot in self.slots.iter().filter(|s| s.running) {
            for effect in &slot.effects {
                let blocks = effect.shared.take_faults();
                if blocks > 0 {
                    eprintln!("hostfx: {} in slot {} went NaN or infinite in {blocks} blocks; reset", effect.config.effect, slot.config.id);
                    events.push(json!({ "slot": slot.config.id, "effect": effect.config.id, "blocks": blocks }));
                }
            }
        }
        for fields in events {
            (self.emit)("fx.effectFault", fields);
        }
    }

    /// `fx.meters`: each running slot's peaks and each effect's meters (gain reduction…) and CPU.
    pub(super) fn say_meters(&mut self) {
        let slots: Vec<Value> = self
            .slots
            .iter()
            .filter(|s| s.running)
            .map(|slot| {
                let (peak_in, peak_out) = slot.shared.take_peaks();
                let effects: Vec<Value> = slot
                    .effects
                    .iter()
                    .map(|e| {
                        let (cpu, _) = e.shared.take_cpu();
                        json!({ "id": e.config.id, "meters": super::status::meters(&e.shared.params), "cpu": cpu })
                    })
                    .collect();
                json!({ "id": slot.config.id, "peakIn": peak_in, "peakOut": peak_out, "effects": effects })
            })
            .collect();
        (self.emit)("fx.meters", json!({ "slots": slots }));
    }
}
