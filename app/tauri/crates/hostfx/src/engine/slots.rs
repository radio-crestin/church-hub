//! Slots and their chains as the server changes them: added, changed in place (parameters, bypass, names, the
//! chain's order and effects) or rebuilt (other channels or kind: the old slot fades out as the new one fades in),
//! and removed.

use super::build::apply_params;
use super::{EffectEntry, Engine};
use crate::config::{EffectConfig, SlotConfig};
use crate::hosted;
use crate::io::Streams;
use crate::plugin;
use crate::processor::{ChainChange, Command, Slot, MAX_CHAIN, MAX_SLOTS};
use std::collections::BTreeMap;
use std::sync::atomic::Ordering;

pub(super) const INSTALLED_PLUGIN: &str = "This effect is an installed plug-in: set its parameters with fx.setPluginParams and its presets with fx.loadPluginPreset";

impl Engine {
    /// Adds a slot, or changes the one with the same id.
    pub fn upsert_slot(&mut self, streams: &mut dyn Streams, mut config: SlotConfig) -> Result<(), String> {
        validate(&config)?;
        self.collect();
        match self.slots.iter().position(|s| s.config.id == config.id) {
            Some(i) if self.slots[i].config.same_structure(&config) => {
                let slot = &mut self.slots[i];
                slot.shared.bypass.store(config.bypass, Ordering::Relaxed);
                let passthrough_changed = slot.config.passthrough != config.passthrough;
                let chain = std::mem::take(&mut config.chain);
                slot.config = SlotConfig { chain: slot.config.chain.clone(), ..config };
                self.replace_chain(i, chain)?;
                if passthrough_changed {
                    self.send_passthrough();
                }
            }
            Some(i) => {
                // Installed plug-ins keep the newest state they reported, not the caller's copy.
                for effect in config.chain.iter_mut() {
                    if let Some(old) = self.slots[i].effects.iter().find(|e| e.config.id == effect.id && e.config.effect == effect.effect && e.hosted.is_some()) {
                        effect.state = old.config.state.clone();
                    }
                }
                let entry = self.new_slot(config)?;
                let old = std::mem::replace(&mut self.slots[i], entry);
                if let Some(attached) = self.attached.as_mut() {
                    let _ = attached.handle.send(Command::Remove(old.key));
                }
                self.add_to_running(i);
                self.send_passthrough();
            }
            None => {
                if self.slots.len() >= MAX_SLOTS {
                    return Err(format!("The engine runs at most {MAX_SLOTS} slots"));
                }
                let entry = self.new_slot(config)?;
                self.slots.push(entry);
                self.add_to_running(self.slots.len() - 1);
                self.send_passthrough();
            }
        }
        self.sync_running(streams);
        Ok(())
    }

    pub fn remove_slot(&mut self, streams: &mut dyn Streams, id: &str) -> Result<(), String> {
        self.collect();
        let i = self.slot_index(id)?;
        let entry = self.slots.remove(i);
        if let Some(attached) = self.attached.as_mut() {
            let _ = attached.handle.send(Command::Remove(entry.key));
        }
        self.send_passthrough();
        self.sync_running(streams);
        Ok(())
    }

    /// Sets a slot's chain: effects with the same id and effect stay as they are (their parameters and bypass
    /// set in place), new ones fade in, and the ones left out fade out.
    pub fn set_chain(&mut self, slot: &str, chain: Vec<EffectConfig>) -> Result<(), String> {
        validate_chain(&chain)?;
        self.collect();
        let i = self.slot_index(slot)?;
        self.replace_chain(i, chain)
    }

    fn replace_chain(&mut self, i: usize, chain: Vec<EffectConfig>) -> Result<(), String> {
        let channels = Slot::channels(self.slots[i].config.inputs.len(), self.slots[i].config.outputs.len());
        let mut old: Vec<EffectEntry> = std::mem::take(&mut self.slots[i].effects);
        let mut next = Vec::with_capacity(chain.len());
        let mut fresh = Vec::new();
        for config in chain {
            match old.iter().position(|e| e.config.same_instance(&config)) {
                Some(at) => {
                    let mut entry = old.remove(at);
                    entry.shared.bypass.store(config.bypass, Ordering::Relaxed);
                    if hosted::is_hosted(&config.effect) {
                        entry.config = EffectConfig { state: entry.config.state.clone(), ..config };
                    } else {
                        // Parameters it leaves out keep their values.
                        apply_params(&entry.shared.params, &config.params);
                        let mut params = std::mem::take(&mut entry.config.params);
                        params.extend(config.params.iter().map(|(k, v)| (k.clone(), *v)));
                        entry.config = EffectConfig { params, ..config };
                    }
                    next.push(entry);
                }
                None => match self.new_effect(config, channels) {
                    Ok(entry) => {
                        fresh.push(entry.key);
                        next.push(entry);
                    }
                    Err(error) => {
                        // Nothing changes: the old chain goes back as it was.
                        next.extend(old);
                        self.slots[i].effects = next;
                        return Err(error);
                    }
                },
            }
        }
        if self.slots[i].running {
            let kind = self.slots[i].config.kind;
            let added: Vec<_> = next.iter_mut().filter(|e| fresh.contains(&e.key)).filter_map(|e| self.build_effect(e, kind, channels, true)).collect();
            let order = next.iter().map(|e| e.key).collect();
            let key = self.slots[i].key;
            if let Some(attached) = self.attached.as_mut() {
                attached.handle.send(Command::SetChain(key, ChainChange::new(order, added)))?;
            }
        }
        let slot = &mut self.slots[i];
        slot.effects = next;
        slot.sync_chain();
        Ok(())
    }

    /// Sets a built-in effect's parameters, all or none (an unknown one changes nothing). Returns the values
    /// applied, clamped to their ranges.
    pub fn set_params(&mut self, slot: &str, effect: &str, values: &BTreeMap<String, f32>) -> Result<BTreeMap<String, f32>, String> {
        let i = self.slot_index(slot)?;
        let entry = self.slots[i].effects.iter_mut().find(|e| e.config.id == effect).ok_or_else(|| format!("Slot \"{slot}\" has no effect \"{effect}\""))?;
        if hosted::is_hosted(&entry.config.effect) {
            return Err(INSTALLED_PLUGIN.into());
        }
        let params = &entry.shared.params;
        let mut indices = Vec::with_capacity(values.len());
        for id in values.keys() {
            let index = params.index_of(id).ok_or_else(|| format!("\"{}\" has no parameter \"{id}\"", entry.config.effect))?;
            if params.info()[index].meter {
                return Err(format!("\"{id}\" is a meter the effect reports; it can't be set"));
            }
            indices.push(index);
        }
        let mut applied = BTreeMap::new();
        for ((id, &value), index) in values.iter().zip(indices) {
            params.set(index, value);
            let value = params.get(index);
            entry.config.params.insert(id.clone(), value);
            applied.insert(id.clone(), value);
        }
        self.slots[i].sync_chain();
        Ok(applied)
    }

    /// Sets every parameter of a built-in effect from one of its presets (the ones it leaves out to their
    /// defaults). Returns the values applied.
    pub fn apply_preset(&mut self, slot: &str, effect: &str, preset: &str) -> Result<BTreeMap<String, f32>, String> {
        let i = self.slot_index(slot)?;
        let id = self.slots[i].effect(effect)?.config.effect.clone();
        if hosted::is_hosted(&id) {
            return Err(INSTALLED_PLUGIN.into());
        }
        let values = preset_values(&id, Some(preset))?;
        self.set_params(slot, effect, &values)
    }

    /// Bypasses a whole slot (`effect` None: an insert passes dry, a send goes silent) or one effect in it.
    pub fn set_bypass(&mut self, slot: &str, effect: Option<&str>, bypass: bool) -> Result<(), String> {
        let i = self.slot_index(slot)?;
        let entry = &mut self.slots[i];
        match effect {
            None => {
                entry.shared.bypass.store(bypass, Ordering::Relaxed);
                entry.config.bypass = bypass;
            }
            Some(effect) => {
                let e = entry.effects.iter_mut().find(|e| e.config.id == effect).ok_or_else(|| format!("Slot \"{slot}\" has no effect \"{effect}\""))?;
                e.shared.bypass.store(bypass, Ordering::Relaxed);
                e.config.bypass = bypass;
                entry.sync_chain();
            }
        }
        Ok(())
    }

    /// The slot as the engine has it now (parameters as set, installed plug-ins' newest states).
    pub fn slot_config(&self, slot: &str) -> Result<SlotConfig, String> {
        Ok(self.slots[self.slot_index(slot)?].config.clone())
    }

    pub(super) fn slot_index(&self, id: &str) -> Result<usize, String> {
        self.slots.iter().position(|s| s.config.id == id).ok_or_else(|| format!("No slot \"{id}\""))
    }
}

/// Every parameter of `effect` (meters aside) at its default, then as `preset` sets it.
fn preset_values(effect: &str, preset: Option<&str>) -> Result<BTreeMap<String, f32>, String> {
    let info = plugin::create(effect).ok_or_else(|| format!("No effect \"{effect}\""))?.info();
    let mut values: BTreeMap<String, f32> = info.params.iter().filter(|p| !p.meter).map(|p| (p.id.to_owned(), p.default)).collect();
    if let Some(name) = preset {
        let preset = info.preset(name).ok_or_else(|| {
            let names: Vec<&str> = info.presets.iter().map(|p| p.name).collect();
            format!("\"{}\" has no preset \"{name}\" (it has: {})", info.name, names.join(", "))
        })?;
        for &(id, value) in preset.values {
            values.insert(id.to_owned(), value);
        }
    }
    Ok(values)
}

fn validate(slot: &SlotConfig) -> Result<(), String> {
    if slot.id.is_empty() {
        return Err("A slot needs an id".into());
    }
    if slot.outputs.is_empty() {
        return Err("A slot needs at least one USB output".into());
    }
    if slot.inputs.iter().chain(&slot.outputs).chain(&slot.passthrough).any(|&c| c == 0) {
        return Err("USB channels are numbered from 1".into());
    }
    validate_chain(&slot.chain)
}

fn validate_chain(chain: &[EffectConfig]) -> Result<(), String> {
    if chain.len() > MAX_CHAIN {
        return Err(format!("A slot's chain holds at most {MAX_CHAIN} effects"));
    }
    for (i, effect) in chain.iter().enumerate() {
        if effect.id.is_empty() {
            return Err("Every effect in a chain needs an id".into());
        }
        if chain[..i].iter().any(|e| e.id == effect.id) {
            return Err(format!("Two effects in the chain have the id \"{}\"", effect.id));
        }
        if plugin::create(&effect.effect).is_none() && !hosted::is_hosted(&effect.effect) {
            return Err(format!("No effect \"{}\"", effect.effect));
        }
    }
    Ok(())
}
