//! The plugin host: runs one of the user's installed VST3 or CLAP plugins for a host FX slot, in
//! its own process, so a crash or a hang can't take the audio engine down.
//!
//!   <program> run --shm <file> --doorbell <name>   host a plugin for the engine (`run`)
//!   <program> scan <bundle>                         print the plugins in a bundle as JSON (`scan`)
//!
//! The engine's side is in `church_hub_hostfx::hosted`, the protocol in `plugin_protocol`.
//! Each format implements `backend::Backend` (`vst3`, `clap`).

pub mod backend;
pub mod clap;
pub mod editor;
#[cfg(target_os = "linux")]
pub mod fdpoll;
pub mod lifetime;
pub mod mainloop;
mod mac_bundle;
mod mac_cpu;
pub mod rt;
pub mod run;
pub mod stdout;
pub mod vst3;

use plugin_protocol::protocol::{Format, PluginDescription};
use backend::Backend;
use std::io::Write;

/// The plugins in a bundle (or single file), with `path` set to it.
pub fn scan(path: &std::path::Path) -> Result<Vec<PluginDescription>, String> {
    let format = match path.extension().and_then(|e| e.to_str()).map(|e| e.to_ascii_lowercase()).as_deref() {
        Some("vst3") => Format::Vst3,
        Some("clap") => Format::Clap,
        _ => return Err(format!("{} isn't a VST3 or CLAP plugin", path.display())),
    };
    let mut plugins = match format {
        Format::Vst3 => vst3::scan(path)?,
        Format::Clap => clap::scan(path)?,
    };
    for plugin in &mut plugins {
        plugin.path = path.to_string_lossy().into_owned();
    }
    Ok(plugins)
}

/// Loads plugin `uid` from the bundle at `path`, set up for `channels` audio channels.
pub fn load(format: Format, path: &std::path::Path, uid: &str, channels: usize) -> Result<Box<dyn Backend>, String> {
    match format {
        Format::Vst3 => vst3::load(path, uid, channels),
        Format::Clap => clap::load(path, uid, channels),
    }
}

/// The plugin host's command line (without the program): `run …` or `scan <bundle>`. Returns the
/// exit code (`run` never returns: it exits when the engine is done with it). Either way only the
/// host writes to the engine's pipe (see `stdout`), and a panic ends the process (see `lifetime`).
pub fn main(args: &[String]) -> i32 {
    use plugin_protocol::protocol::{ScanOutput, RUN, SCAN};
    lifetime::abort_on_panic();
    let mut out = stdout::claim();
    match args.first().map(String::as_str) {
        Some(RUN) => run::run(&args[1..], out),
        Some(SCAN) if args.len() == 2 => match scan(std::path::Path::new(&args[1])) {
            Ok(plugins) => {
                let line = serde_json::to_string(&ScanOutput { plugins }).unwrap_or_default();
                match writeln!(out, "{line}").and_then(|_| out.flush()) {
                    Ok(()) => 0,
                    Err(e) => {
                        eprintln!("couldn't write the scan: {e}");
                        1
                    }
                }
            }
            Err(e) => {
                eprintln!("{e}");
                1
            }
        },
        _ => {
            eprintln!("usage: run --shm <file> --doorbell <name> | scan <bundle>");
            2
        }
    }
}
