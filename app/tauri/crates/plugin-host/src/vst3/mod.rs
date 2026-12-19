//! VST3 plugins (the `vst3` crate's bindings, MIT/Apache-2.0; never vst3-sys, which is GPL-3).
//!
//! - `module`: loading a bundle and reading its factory.
//! - `com`: the host's COM objects the plugin calls.
//! - `plugin`: a loaded plugin as a `Backend`, and its audio side.
//! - `preset`: the .vstpreset format (a slot's saved state and preset files alike).
//! - `runloop`: the timers and file descriptors a plugin's window runs on, on Linux.

pub mod com;
pub mod module;
pub mod plugin;
pub mod preset;
#[cfg(target_os = "linux")]
pub mod runloop;

use crate::backend::Backend;
use plugin_protocol::protocol::{category_of, Format, PluginDescription};
use module::{ClassInfo, Module};
use std::path::Path;
use vst3::Steinberg::TUID;

const AUDIO_MODULE_CLASS: &str = "Audio Module Class";

/// A class id as VST3 writes it in presets: 32 hex digits, the same on every system.
pub fn uid_string(cid: &TUID) -> String {
    let b: Vec<u32> = cid.iter().map(|&x| x as u8 as u32).collect();
    let words = if cfg!(windows) {
        // COM's layout: the first word little-endian, the second's halves swapped.
        [b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24, b[5] << 24 | b[4] << 16 | b[7] << 8 | b[6], b[8] << 24 | b[9] << 16 | b[10] << 8 | b[11], b[12] << 24 | b[13] << 16 | b[14] << 8 | b[15]]
    } else {
        [b[0] << 24 | b[1] << 16 | b[2] << 8 | b[3], b[4] << 24 | b[5] << 16 | b[6] << 8 | b[7], b[8] << 24 | b[9] << 16 | b[10] << 8 | b[11], b[12] << 24 | b[13] << 16 | b[14] << 8 | b[15]]
    };
    words.iter().map(|w| format!("{w:08X}")).collect()
}

/// The plugin a class is, as the scan describes it.
pub fn describe(class: &ClassInfo, factory_vendor: &str) -> PluginDescription {
    let features: Vec<String> = class.sub_categories.split('|').filter(|s| !s.is_empty()).map(str::to_owned).collect();
    let instrument = features.iter().any(|f| f.eq_ignore_ascii_case("Instrument") || f.eq_ignore_ascii_case("Synth") || f.eq_ignore_ascii_case("Sampler"));
    PluginDescription {
        format: Format::Vst3,
        uid: uid_string(&class.cid),
        name: class.name.clone(),
        vendor: if class.vendor.is_empty() { factory_vendor.to_owned() } else { class.vendor.clone() },
        version: class.version.clone(),
        category: category_of(&features).to_owned(),
        // "Fx|Reverb" reads better whole for an agent.
        features: if class.sub_categories.is_empty() { Vec::new() } else { vec![class.sub_categories.clone()] },
        path: String::new(),
        effect: !instrument,
    }
}

fn audio_classes(module: &Module) -> Vec<ClassInfo> {
    module.classes().into_iter().filter(|c| c.category == AUDIO_MODULE_CLASS).collect()
}

pub fn scan(path: &Path) -> Result<Vec<PluginDescription>, String> {
    let module = Module::load(path)?;
    let vendor = module.vendor();
    Ok(audio_classes(&module).iter().map(|c| describe(c, &vendor)).collect())
}

pub fn load(path: &Path, uid: &str, channels: usize) -> Result<Box<dyn Backend>, String> {
    let module = Module::load(path)?;
    let class = audio_classes(&module).into_iter().find(|c| uid_string(&c.cid).eq_ignore_ascii_case(uid)).ok_or_else(|| format!("{} has no plugin {uid}", path.display()))?;
    Ok(Box::new(plugin::Vst3Plugin::load(module, &class, &path.to_string_lossy(), channels)?))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn class_ids_print_the_same_on_every_system() {
        let cid = vst3::uid(0x6E332252, 0x54224A00, 0xAA69301A, 0xF318797D);
        assert_eq!(uid_string(&cid), "6E33225254224A00AA69301AF318797D");
    }
}
