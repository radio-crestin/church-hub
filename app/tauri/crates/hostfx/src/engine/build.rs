//! Building what goes to the audio thread: an effect's entry and its audio-thread half, a whole slot, the
//! passthrough routes.

use super::status::channel_problem;
use super::{EffectEntry, Engine, SlotEntry};
use crate::config::{EffectConfig, SlotConfig};
use crate::hosted::proxy::NotInstalled;
use crate::hosted::{self, Instance};
use crate::plugin::{self, Params, Plugin};
use crate::processor::{Command, Effect, EffectShared, Slot, SlotKind};
use serde_json::Value;
use std::sync::Arc;

impl Engine {
    /// An effect's control-side entry: its parameters set, an installed plug-in's host started in the background
    /// when a scan found it (else it waits for one).
    pub(super) fn new_effect(&mut self, config: EffectConfig, channels: usize) -> Result<EffectEntry, String> {
        let key = self.next_key();
        if hosted::is_hosted(&config.effect) {
            let mut config = config;
            let data = hosted_data(&config.state);
            config.state = serde_json::json!({ "data": data });
            let hosted = self.start_hosted(&config.effect, channels, data)?;
            let shared = Arc::new(EffectShared::new(Params::new(&[]), config.bypass));
            return Ok(EffectEntry { config, key, shared, latency: 0, hosted, failed: None });
        }
        let plugin = plugin::create(&config.effect).ok_or_else(|| format!("No effect \"{}\"", config.effect))?;
        let shared = Arc::new(EffectShared::new(Params::new(plugin.info().params), config.bypass));
        apply_params(&shared.params, &config.params);
        Ok(EffectEntry { config, key, shared, latency: 0, hosted: None, failed: None })
    }

    /// Starts the plug-in host of an installed plug-in if the scan found it, from where the scan found it.
    /// Never from a path in the setup: any client can write that.
    fn start_hosted(&self, effect: &str, channels: usize, data: Option<String>) -> Result<Option<Arc<Instance>>, String> {
        let Some(plugin) = self.catalog.find(effect) else { return Ok(None) };
        let (rate, block) = match &self.attached {
            Some(a) => (a.sample_rate as f64, a.handle.max_block as u32),
            None => (self.settings.sample_rate.unwrap_or(48_000) as f64, self.settings.buffer_frames.unwrap_or(super::DEFAULT_BUFFER)),
        };
        Instance::start(effect, &plugin.path, channels, rate, block, data).map(Some)
    }

    /// The audio thread's half of an effect, built and prepared here.
    pub(super) fn build_effect(&self, entry: &mut EffectEntry, kind: SlotKind, channels: usize, fade_in: bool) -> Option<Box<Effect>> {
        let attached = self.attached.as_ref()?;
        let plugin: Box<dyn Plugin> = match &entry.hosted {
            Some(instance) => Box::new(instance.proxy(kind)),
            None if hosted::is_hosted(&entry.config.effect) => Box::new(NotInstalled(kind)),
            None => {
                let mut plugin = plugin::create(&entry.config.effect)?;
                plugin.set_state(&entry.config.state);
                plugin
            }
        };
        let effect = Effect::new(entry.key, plugin, entry.shared.clone(), channels, attached.handle.sample_rate, attached.handle.max_block, fade_in);
        entry.latency = effect.latency();
        Some(effect)
    }

    /// Builds the slot's audio-thread half and sends it, when the engine runs and the slot fits its device.
    pub(super) fn add_to_running(&mut self, index: usize) {
        let Some(attached) = self.attached.as_ref() else { return };
        let (ins, outs, rate, block) = (attached.in_channels, attached.out_channels, attached.handle.sample_rate, attached.handle.max_block);
        if channel_problem(&self.slots[index].config, ins, outs).is_some() {
            return;
        }
        let mut entry = std::mem::take(&mut self.slots[index].effects);
        let config = &self.slots[index].config;
        let (kind, channels) = (config.kind, Slot::channels(config.inputs.len(), config.outputs.len()));
        let chain: Vec<Box<Effect>> = entry.iter_mut().filter_map(|e| self.build_effect(e, kind, channels, false)).collect();
        let slot = &mut self.slots[index];
        slot.effects = entry;
        let inputs: Vec<usize> = slot.config.inputs.iter().map(|&c| c as usize - 1).collect();
        let outputs: Vec<usize> = slot.config.outputs.iter().map(|&c| c as usize - 1).collect();
        let built = Slot::new(slot.key, kind, slot.shared.clone(), chain, &inputs, &outputs, rate, block);
        if let Some(attached) = self.attached.as_mut() {
            slot.running = attached.handle.send(Command::Add(built)).is_ok();
        }
    }

    pub(super) fn send_passthrough(&mut self) {
        let Some(attached) = self.attached.as_mut() else { return };
        let (ins, outs) = (attached.in_channels, attached.out_channels);
        let mut routes: Vec<(usize, usize)> =
            self.slots.iter().flat_map(|s| s.config.passthrough.iter()).map(|&c| (c as usize - 1, c as usize - 1)).filter(|&(i, o)| i < ins && o < outs).collect();
        routes.sort_unstable();
        routes.dedup();
        let _ = attached.handle.send(Command::Passthrough(routes.into_boxed_slice()));
    }

    /// A slot's entry, its effects built (not running yet).
    pub(super) fn new_slot(&mut self, config: SlotConfig) -> Result<SlotEntry, String> {
        let channels = Slot::channels(config.inputs.len(), config.outputs.len());
        let mut effects = Vec::with_capacity(config.chain.len());
        for effect in config.chain.iter().cloned() {
            effects.push(self.new_effect(effect, channels)?);
        }
        let key = self.next_key();
        let shared = Arc::new(crate::processor::SlotShared::new(config.bypass));
        let mut entry = SlotEntry { config, key, shared, effects, running: false };
        entry.sync_chain();
        Ok(entry)
    }
}

pub(super) fn apply_params(params: &Params, values: &std::collections::BTreeMap<String, f32>) {
    for (id, value) in values {
        if let Some(index) = params.index_of(id).filter(|&i| !params.info()[i].meter) {
            params.set(index, *value);
        }
    }
}

/// An installed plug-in's own state as the setup carries it (`{ "data": base64 }`).
pub(super) fn hosted_data(state: &Value) -> Option<String> {
    state.get("data").and_then(Value::as_str).map(str::to_owned)
}
