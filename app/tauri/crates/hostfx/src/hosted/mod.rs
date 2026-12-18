//! The user's own installed plug-ins (VST3, CLAP) in Host FX chains, each in its own plug-in host
//! process (`church-hub-plugin-host`), so a crash or a hang costs that effect a block, never the engine.
//!
//! - `call`: a request to a host, run off the caller's thread.
//! - `instance`: one plug-in host process for an effect (start, requests, crashes and restarts).
//! - `proxy`: the `Plugin` on the audio thread that hands blocks to the host.
//! - `catalog`: finding installed plug-ins (scanned out of process, on request only) and the blocklist.
//! - `presets`: the plug-ins' own preset files, and saving new ones.
//! - `job_object`: Windows ends the hosts with the engine.
//!
//! What the engine and the host process share (the protocol, the shared audio block, the doorbell)
//! is the `plugin-protocol` crate.

pub mod call;
pub mod catalog;
pub mod instance;
mod job_object;
mod low_priority;
pub mod presets;
pub mod proxy;

pub use call::PluginCall;
pub use catalog::Catalog;
pub use instance::{HostedStatus, Instance};
pub use plugin_protocol::protocol::Format;
pub(crate) use plugin_protocol::{doorbell, lines, protocol, shm};

use crate::plugin::PluginInfo;
use std::path::PathBuf;
use std::sync::RwLock;

static HOST_COMMAND: RwLock<Option<(PathBuf, Vec<String>)>> = RwLock::new(None);

/// The plug-in host program and the arguments before its own.
pub fn set_host_command(program: PathBuf, prefix: Vec<String>) {
    *HOST_COMMAND.write().unwrap_or_else(|p| p.into_inner()) = Some((program, prefix));
}

/// The plug-in host program: as set, else `church-hub-plugin-host` beside this executable, named as it is: Tauri's
/// `externalBin` layout on every OS (macOS `Contents/MacOS`, Windows the install folder, Linux `usr/bin`), and
/// `app/tauri/bin` in development, where `church-hub-audio-<triple>` finds `church-hub-plugin-host-<triple>`.
pub fn host_command() -> Option<(PathBuf, Vec<String>)> {
    if let Some(set) = HOST_COMMAND.read().unwrap_or_else(|p| p.into_inner()).clone() {
        return Some(set);
    }
    let exe = std::env::current_exe().ok()?;
    let beside = exe.parent()?.join(host_file_name(exe.file_name()?.to_str()?));
    beside.is_file().then(|| (beside, Vec::new()))
}

/// `church-hub-audio-x86_64-pc-windows-msvc.exe` → `church-hub-plugin-host-x86_64-pc-windows-msvc.exe`; any
/// other executable → `church-hub-plugin-host[.exe]`.
fn host_file_name(exe: &str) -> String {
    let plain = if cfg!(windows) { "church-hub-plugin-host.exe" } else { "church-hub-plugin-host" };
    exe.strip_prefix("church-hub-audio").map_or_else(|| plain.to_owned(), |suffix| format!("church-hub-plugin-host{suffix}"))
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

#[cfg(test)]
mod tests {
    #[test]
    fn the_plugin_host_is_named_like_the_audio_process() {
        assert_eq!(super::host_file_name("church-hub-audio"), "church-hub-plugin-host");
        assert_eq!(super::host_file_name("church-hub-audio.exe"), "church-hub-plugin-host.exe");
        assert_eq!(super::host_file_name("church-hub-audio-aarch64-apple-darwin"), "church-hub-plugin-host-aarch64-apple-darwin");
        assert!(super::host_file_name("hostfx-tests-1a2b").starts_with("church-hub-plugin-host"));
    }
}
