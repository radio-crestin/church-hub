//! A CLAP plugin's parameters as `ParamDesc`s, in its plain values.

use clack_extensions::params::{ParamInfoBuffer, ParamInfoFlags, PluginParams};
use clack_host::events::event_types::ParamValueEvent;
use clack_host::events::io::{OutputEventBuffer, TryPushError};
use clack_host::prelude::*;
use crate::backend::ParamChange;
use plugin_protocol::protocol::ParamDesc;

/// Stepped parameters with at most this many steps list each step's text.
const MAX_CHOICES: u32 = 64;

/// One parameter's info, owned.
#[derive(Debug, Clone)]
pub struct Info {
    pub id: u32,
    pub flags: ParamInfoFlags,
    pub name: String,
    pub module: String,
    pub min: f64,
    pub max: f64,
    pub default: f64,
}

impl Info {
    pub fn steps(&self) -> u32 {
        match self.flags.contains(ParamInfoFlags::IS_STEPPED) {
            true => (self.max - self.min).round().max(0.0) as u32,
            false => 0,
        }
    }

    /// `plain` as the parameter can take it: in range, whole steps rounded.
    pub fn coerce(&self, plain: f64) -> f64 {
        let value = plain.clamp(self.min, self.max);
        match self.flags.contains(ParamInfoFlags::IS_STEPPED) {
            true => value.round(),
            false => value,
        }
    }
}

pub fn all(ext: &PluginParams, plugin: &PluginMainThreadHandle) -> Vec<Info> {
    let mut buffer = ParamInfoBuffer::new();
    (0..ext.count(plugin))
        .filter_map(|index| {
            let info = ext.get_info(plugin, index, &mut buffer)?;
            Some(Info {
                id: info.id.get(),
                flags: info.flags,
                name: String::from_utf8_lossy(info.name).into_owned(),
                module: String::from_utf8_lossy(info.module).into_owned(),
                min: info.min_value,
                max: info.max_value,
                default: info.default_value,
            })
        })
        .collect()
}

pub fn find(ext: &PluginParams, plugin: &PluginMainThreadHandle, id: u32) -> Option<Info> {
    all(ext, plugin).into_iter().find(|info| info.id == id)
}

/// The plugin's value for `id` now, plain.
pub fn value(ext: &PluginParams, plugin: &PluginMainThreadHandle, info: &Info) -> f64 {
    ClapId::from_raw(info.id).and_then(|id| ext.get_value(plugin, id)).unwrap_or(info.default)
}

/// `value` as the plugin shows it ("-6.0 dB"), else the number.
pub fn text(ext: &PluginParams, plugin: &PluginMainThreadHandle, id: u32, value: f64) -> String {
    let mut buffer = [0u8; 256];
    ClapId::from_raw(id)
        .and_then(|id| ext.value_to_text(plugin, id, value, &mut buffer).ok())
        .map(|text| String::from_utf8_lossy(text).trim().to_string())
        .unwrap_or_else(|| format!("{value}"))
}

pub fn describe(ext: &PluginParams, plugin: &PluginMainThreadHandle, info: &Info, value: f64) -> ParamDesc {
    let steps = info.steps();
    let choices = match steps > 0 && steps <= MAX_CHOICES {
        true => (0..=steps).map(|step| text(ext, plugin, info.id, info.min + step as f64)).collect(),
        false => Vec::new(),
    };
    ParamDesc {
        id: info.id,
        name: info.name.clone(),
        unit: String::new(),
        group: info.module.clone(),
        min: info.min,
        max: info.max,
        default: info.default,
        value,
        text: text(ext, plugin, info.id, value),
        steps,
        choices,
        read_only: info.flags.contains(ParamInfoFlags::IS_READONLY),
        hidden: info.flags.contains(ParamInfoFlags::IS_HIDDEN),
        bypass: info.flags.contains(ParamInfoFlags::IS_BYPASS),
    }
}

/// The CLAP event for a change, at the block's first sample.
pub fn event(change: &ParamChange) -> Option<ParamValueEvent> {
    Some(ParamValueEvent::new(0, ClapId::from_raw(change.id)?, Pckn::match_all(), change.value))
}

/// Where the plugin's output events go: parameter values to `F`, the rest (gestures) dropped.
pub struct ParamSink<F: FnMut(ParamChange)>(pub F);

impl<F: FnMut(ParamChange)> OutputEventBuffer for ParamSink<F> {
    fn try_push(&mut self, event: &UnknownEvent) -> Result<(), TryPushError> {
        if let Some(change) = event.as_event::<ParamValueEvent>() {
            if let Some(id) = change.param_id() {
                (self.0)(ParamChange { id: id.get(), value: change.value() });
            }
        }
        Ok(())
    }
}
