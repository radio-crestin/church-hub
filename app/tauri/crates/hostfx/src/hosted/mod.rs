//! The user's own installed plug-ins (VST3, CLAP) in Host FX chains, each in its own plug-in host
//! process (`church-hub-plugin-host`), so a crash or a hang costs that effect a block, never the engine.
//!
//! - `instance`: one plug-in host process for an effect (start, requests, crashes and restarts).
//! - `proxy`: the `Plugin` on the audio thread that hands blocks to the host.
//! - `catalog`: finding installed plug-ins (scanned out of process, on request only) and the blocklist.
//! - `presets`: the plug-ins' own preset files, and saving new ones.
//!
//! What the engine and the host process share (the protocol, the shared audio block, the doorbell)
//! is the `plugin-protocol` crate.

pub mod catalog;
pub mod instance;
pub mod presets;
pub mod proxy;

pub use catalog::Catalog;
pub use instance::{HostedStatus, Instance};
pub use plugin_protocol::protocol::Format;
pub(crate) use plugin_protocol::{doorbell, protocol, shm};

use crate::plugin::PluginInfo;
use std::path::PathBuf;
use std::sync::RwLock;

static HOST_COMMAND: RwLock<Option<(PathBuf, Vec<String>)>> = RwLock::new(None);

/// The plug-in host program and the arguments before its own.
pub fn set_host_command(program: PathBuf, prefix: Vec<String>) {
    *HOST_COMMAND.write().unwrap_or_else(|p| p.into_inner()) = Some((program, prefix));
}

/// The plug-in host program: as set, else `church-hub-plugin-host` beside this executable (the
/// sidecar layout on every OS: macOS keeps it in `Contents/MacOS` with the engine).
pub fn host_command() -> Option<(PathBuf, Vec<String>)> {
    if let Some(set) = HOST_COMMAND.read().unwrap_or_else(|p| p.into_inner()).clone() {
        return Some(set);
    }
    let exe = std::env::current_exe().ok()?;
    let name = if cfg!(windows) { "church-hub-plugin-host.exe" } else { "church-hub-plugin-host" };
    let beside = exe.parent()?.join(name);
    beside.is_file().then(|| (beside, Vec::new()))
}

/// An installed plug-in's effect id ("vst3:…", "clap:…"), not a built-in effect.
pub fn is_hosted(effect_id: &str) -> bool {
    Format::parse_effect_id(effect_id).is_some()
}

/// What the engine's generic code sees of a hosted plug-in: its parameters live in the plug-in host.
pub static HOSTED_INFO: PluginInfo = PluginInfo {
    id: "hosted",
    name: "Installed plug-in",
    category: "other",
    description: "One of the user's installed VST3 or CLAP plug-ins, running in its own process.",
    tags: &[],
    notes: "",
    source: "Installed by the user; not distributed with the app.",
    params: &[],
    presets: &[],
};
