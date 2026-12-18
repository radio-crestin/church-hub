//! Installed plug-ins: the catalog (scanned only when asked), each effect's plug-in host (its parameters,
//! presets, editor and state), and keeping them running: restarting crashed hosts, starting effects a scan
//! found, and telling the server their newest states and their crashes.

use super::Engine;
use crate::hosted::catalog::CatalogView;
use crate::hosted::instance::Status;
use crate::hosted::presets::{self, PresetFile};
use crate::hosted::protocol::{ParamDesc, ParamSet};
use crate::hosted::{self, Instance};
use crate::processor::{ChainChange, Command, Slot};
use serde_json::{json, Value};
use std::sync::Arc;

/// A VST3 processor applies parameter changes only while it processes audio: what it says of its state while
/// it doesn't run may be stale.
const NOT_RUNNING: &str = "isn't running: a plug-in's settings are read while it plays (add the slot to a running engine first)";

impl Engine {
    /// The installed plug-ins found by the last scan, the blocklist and a scan's progress. Never scans.
    pub fn plugins(&self) -> CatalogView {
        self.catalog.view()
    }

    /// Scans the plug-in folders in the background (`force`: unchanged bundles too); `fx.scanDone` says when it ends.
    pub fn scan_plugins(&mut self, force: bool) -> Result<CatalogView, String> {
        self.catalog.scan(force)?;
        self.scanning = true;
        Ok(self.catalog.view())
    }

    pub fn unblock_plugin(&self, path: &str) -> Result<CatalogView, String> {
        self.catalog.unblock(path)?;
        Ok(self.catalog.view())
    }

    pub fn set_plugin_folders(&self, folders: Vec<String>) -> CatalogView {
        self.catalog.set_folders(folders);
        self.catalog.view()
    }

    /// The plug-in host of an effect running an installed plug-in.
    fn instance(&self, slot: &str, effect: &str) -> Result<Arc<Instance>, String> {
        let entry = self.slots[self.slot_index(slot)?].effect(effect)?;
        entry.hosted.clone().ok_or_else(|| match (entry.plugin_missing(), hosted::is_hosted(&entry.config.effect)) {
            (true, _) => not_installed(&entry.config.effect),
            _ => format!("\"{effect}\" is a built-in effect, not an installed plug-in"),
        })
    }

    /// The plug-in host of an effect whose slot plays now, for reading its state.
    fn playing_instance(&self, slot: &str, effect: &str) -> Result<Arc<Instance>, String> {
        let instance = self.instance(slot, effect)?;
        if !self.slots[self.slot_index(slot)?].running || !matches!(instance.status(), Status::Running { .. }) {
            return Err(format!("\"{effect}\" {NOT_RUNNING}"));
        }
        Ok(instance)
    }

    pub fn plugin_params(&self, slot: &str, effect: &str) -> Result<Vec<ParamDesc>, String> {
        self.instance(slot, effect)?.params()
    }

    /// Sets parameters by id or name, as numbers in their units or as text the plug-in reads.
    pub fn set_plugin_params(&self, slot: &str, effect: &str, values: Vec<ParamSet>) -> Result<Vec<ParamDesc>, String> {
        self.instance(slot, effect)?.set_params(values)
    }

    /// The plug-in's own state now (`{ "data": base64 }`), as a song's saved FX keeps it.
    pub fn plugin_state(&mut self, slot: &str, effect: &str) -> Result<Value, String> {
        let data = self.playing_instance(slot, effect)?.current_state().ok_or("The plug-in didn't give its state")?;
        let state = json!({ "data": data });
        self.keep_state(slot, effect, state.clone());
        Ok(state)
    }

    /// The plug-in's factory presets and its preset files.
    pub fn plugin_presets(&self, slot: &str, effect: &str) -> Result<Value, String> {
        let instance = self.instance(slot, effect)?;
        let description = instance.loaded().map(|l| l.description).ok_or("The plug-in isn't running")?;
        let factory = instance.programs().unwrap_or_default();
        Ok(json!({ "factory": factory, "files": presets::list(&description, &self.plugin_presets) }))
    }

    /// Loads a preset by name: a preset file first, else a factory preset.
    pub fn load_plugin_preset(&self, slot: &str, effect: &str, name: &str) -> Result<Value, String> {
        let instance = self.instance(slot, effect)?;
        let description = instance.loaded().map(|l| l.description).ok_or("The plug-in isn't running")?;
        if let Some(file) = presets::find(&description, &self.plugin_presets, name) {
            let bytes = std::fs::read(&file.path).map_err(|e| format!("Couldn't read {}: {e}", file.path))?;
            instance.set_state(base64::Engine::encode(&base64::engine::general_purpose::STANDARD, bytes))?;
            return Ok(json!({ "name": file.name, "source": "file", "path": file.path }));
        }
        let programs = instance.programs()?;
        let index = programs.iter().position(|p| p.trim().eq_ignore_ascii_case(name.trim())).ok_or_else(|| {
            let files: Vec<String> = presets::list(&description, &self.plugin_presets).into_iter().map(|f| f.name).collect();
            let all: Vec<&str> = files.iter().map(String::as_str).chain(programs.iter().map(String::as_str)).take(30).collect();
            if all.is_empty() {
                format!("{} has no presets yet", description.name)
            } else {
                format!("{} has no preset \"{name}\" (it has: {})", description.name, all.join(", "))
            }
        })?;
        instance.load_program(index as u32)?;
        Ok(json!({ "name": programs[index], "source": "factory" }))
    }

    /// Saves the plug-in's current state as the user's preset `name`, in the plug-in's own format.
    pub fn save_plugin_preset(&self, slot: &str, effect: &str, name: &str) -> Result<PresetFile, String> {
        let instance = self.playing_instance(slot, effect)?;
        let description = instance.loaded().map(|l| l.description).ok_or("The plug-in isn't running")?;
        let data = instance.current_state().ok_or("The plug-in didn't give its state")?;
        let bytes = base64::Engine::decode(&base64::engine::general_purpose::STANDARD, data).map_err(|e| e.to_string())?;
        presets::save(&description, &self.plugin_presets, name, &bytes)
    }

    /// Opens (or closes) the plug-in's own window on the desktop.
    pub fn plugin_editor(&self, slot: &str, effect: &str, open: bool) -> Result<(), String> {
        let instance = self.instance(slot, effect)?;
        if open {
            instance.open_editor()
        } else {
            instance.close_editor()
        }
    }

    /// Starts a plug-in again that crashed too often or didn't load.
    pub fn restart_plugin(&self, slot: &str, effect: &str) -> Result<(), String> {
        self.instance(slot, effect)?.restart();
        Ok(())
    }

    /// Restarts crashed plug-in hosts, starts effects a scan found since, says when a plug-in crashed, and
    /// sends the newest state of plug-ins that changed (read only while their slot plays).
    pub(super) fn tick_hosted(&mut self) {
        self.start_found_plugins();
        let mut events = Vec::new();
        for slot in self.slots.iter_mut() {
            for effect in slot.effects.iter_mut() {
                let Some(instance) = &effect.hosted else { continue };
                instance.tick();
                let status = instance.status();
                let failed = match &status {
                    Status::Crashed { message, .. } | Status::Failed { message } => Some(message.clone()),
                    _ => None,
                };
                if failed.is_some() && failed != effect.failed {
                    events.push(("fx.pluginCrashed", json!({ "slot": slot.config.id, "effect": effect.config.id, "status": status })));
                }
                effect.failed = failed;
                if slot.running && matches!(status, Status::Running { .. }) && instance.state_changed() {
                    if let Some(data) = instance.current_state() {
                        effect.config.state = json!({ "data": data });
                        events.push(("fx.pluginState", json!({ "slot": slot.config.id, "effect": effect.config.id, "state": effect.config.state })));
                    }
                }
            }
            slot.sync_chain();
        }
        for (name, fields) in events {
            (self.emit)(name, fields);
        }
    }

    fn keep_state(&mut self, slot: &str, effect: &str, state: Value) {
        let Ok(i) = self.slot_index(slot) else { return };
        let slot = &mut self.slots[i];
        if let Some(entry) = slot.effects.iter_mut().find(|e| e.config.id == effect) {
            entry.config.state = state;
        }
        slot.sync_chain();
    }

    /// Effects waiting for an installed plug-in a scan has found since: their hosts start, and a running slot
    /// takes them in (fading in where the placeholder played).
    fn start_found_plugins(&mut self) {
        for i in 0..self.slots.len() {
            let channels = Slot::channels(self.slots[i].config.inputs.len(), self.slots[i].config.outputs.len());
            let waiting: Vec<usize> = (0..self.slots[i].effects.len())
                .filter(|&j| self.slots[i].effects[j].plugin_missing() && self.catalog.find(&self.slots[i].effects[j].config.effect).is_some())
                .collect();
            if waiting.is_empty() {
                continue;
            }
            let mut added = Vec::new();
            for j in waiting {
                let config = self.slots[i].effects[j].config.clone();
                let Ok(found) = self.new_effect(config, channels) else { continue };
                let kind = self.slots[i].config.kind;
                let mut found = found;
                if self.slots[i].running {
                    if let Some(effect) = self.build_effect(&mut found, kind, channels, true) {
                        added.push(effect);
                    }
                }
                self.slots[i].effects[j] = found;
            }
            if self.slots[i].running && !added.is_empty() {
                let order = self.slots[i].effects.iter().map(|e| e.key).collect();
                let key = self.slots[i].key;
                if let Some(attached) = self.attached.as_mut() {
                    let _ = attached.handle.send(Command::SetChain(key, ChainChange::new(order, added)));
                }
            }
        }
    }
}

pub(super) fn not_installed(effect: &str) -> String {
    format!("The plug-in {effect} isn't installed (or wasn't found yet: scan for plug-ins)")
}
