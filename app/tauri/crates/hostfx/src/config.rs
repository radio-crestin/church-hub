//! What the server tells the engine to run: the device, and the slots with their chains. The server owns it
//! (in the mixing database) and sends it again whenever the engine starts; the engine keeps nothing on disk.

use crate::processor::SlotKind;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
use std::path::PathBuf;

/// Where and how the engine runs, and where its downloads are. Every field is optional in `fx.configure`: what
/// is left out stays as it was.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// The audio device (as the daemon lists it; `null` for none). None: the engine doesn't run.
    pub device_id: Option<String>,
    /// Frames per period, 16-1024 (64 by default: 1.3 ms at 48 kHz).
    pub buffer_frames: Option<u32>,
    /// None: the device's own rate (`0` in `fx.configure` goes back to it).
    pub sample_rate: Option<u32>,
    /// ONNX Runtime's library and the voice isolator's weights, as the server downloaded them.
    pub ort_lib_path: Option<PathBuf>,
    pub model_path: Option<PathBuf>,
}

impl Settings {
    pub fn merge(&mut self, other: Settings) {
        let Settings { device_id, buffer_frames, sample_rate, ort_lib_path, model_path } = other;
        if device_id.is_some() {
            self.device_id = device_id.filter(|d| !d.is_empty());
        }
        self.buffer_frames = buffer_frames.or(self.buffer_frames);
        if let Some(rate) = sample_rate {
            self.sample_rate = (rate != 0).then_some(rate);
        }
        self.ort_lib_path = ort_lib_path.or(self.ort_lib_path.take());
        self.model_path = model_path.or(self.model_path.take());
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SlotConfig {
    pub id: String,
    /// "Vocal plate": also the return channel's name on the console.
    pub name: String,
    pub kind: SlotKind,
    /// USB channels the chain reads (console → computer) and writes (computer → console), 1-based.
    pub inputs: Vec<u16>,
    pub outputs: Vec<u16>,
    /// USB channels copied through unchanged (the rest of an X32 card block of 8 an insert moved to USB).
    #[serde(default)]
    pub passthrough: Vec<u16>,
    #[serde(default)]
    pub bypass: bool,
    /// The effects, in signal order (at most `MAX_CHAIN`).
    #[serde(default)]
    pub chain: Vec<EffectConfig>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EffectConfig {
    /// Unique in its chain.
    pub id: String,
    /// A built-in effect's id (`plate`), or an installed plug-in's (`vst3:…`, `clap:…`).
    pub effect: String,
    #[serde(default)]
    pub bypass: bool,
    /// A built-in effect's parameters, by id.
    #[serde(default)]
    pub params: BTreeMap<String, f32>,
    /// What the effect needs besides its parameters: an installed plug-in's own state (`{ "data": base64 }`).
    #[serde(default)]
    pub state: Value,
}

impl SlotConfig {
    /// Changes the audio thread must rebuild the slot for (the chain and everything else change in place).
    pub fn same_structure(&self, other: &SlotConfig) -> bool {
        self.kind == other.kind && self.inputs == other.inputs && self.outputs == other.outputs
    }
}

impl EffectConfig {
    /// The same effect instance, its parameters and bypass set in place; else it is built again.
    pub fn same_instance(&self, other: &EffectConfig) -> bool {
        // An installed plug-in's state changes as it runs (it is reported, not rebuilt from).
        let state_matters = !crate::hosted::is_hosted(&self.effect);
        self.id == other.id && self.effect == other.effect && (!state_matters || self.state == other.state)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_slot_reads_from_the_servers_json_with_its_defaults() {
        let slot: SlotConfig = serde_json::from_str(r#"{ "id": "a", "name": "A", "kind": "insert", "inputs": [3], "outputs": [3], "chain": [{ "id": "e1", "effect": "gain" }] }"#).unwrap();
        assert_eq!(slot.kind, SlotKind::Insert);
        assert!(slot.passthrough.is_empty() && !slot.bypass);
        assert_eq!(slot.chain[0].effect, "gain");
        assert!(slot.chain[0].params.is_empty());
    }

    #[test]
    fn settings_merge_what_is_given_and_an_empty_device_clears_it() {
        let mut settings = Settings { device_id: Some("x".into()), buffer_frames: Some(64), ..Default::default() };
        settings.merge(Settings { buffer_frames: Some(128), ..Default::default() });
        assert_eq!((settings.device_id.as_deref(), settings.buffer_frames), (Some("x"), Some(128)));
        settings.merge(Settings { device_id: Some(String::new()), ..Default::default() });
        assert_eq!(settings.device_id, None);
        settings.merge(Settings { sample_rate: Some(44_100), ..Default::default() });
        assert_eq!(settings.sample_rate, Some(44_100));
        settings.merge(Settings { sample_rate: Some(0), ..Default::default() });
        assert_eq!(settings.sample_rate, None);
    }
}
