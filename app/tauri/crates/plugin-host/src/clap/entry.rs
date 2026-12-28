//! Loading a CLAP file or bundle. On macOS a `.clap` is a bundle: its binary is
//! `Contents/MacOS/<CFBundleExecutable>` (or the only file there), and the plugin's entry is
//! initialized with the bundle's path. Elsewhere the `.clap` is the library itself.

use clack_host::entry::LibraryEntry;
use clack_host::prelude::PluginEntry;
use std::ffi::CString;
use std::path::Path;

use crate::{mac_bundle, mac_cpu};

pub fn load(path: &Path) -> Result<PluginEntry, String> {
    let fail = |e: &dyn std::fmt::Display| format!("Couldn't load {}: {e}", path.display());
    let bundle = CString::new(path.to_string_lossy().into_owned()).map_err(|e| fail(&e))?;
    let binary = match mac_bundle::binary(path) {
        Ok(binary) => binary,
        // A binary Info.plist and several files: macOS's own bundle reader decides.
        #[cfg(target_os = "macos")]
        Err(_) if path.is_dir() => return unsafe { PluginEntry::load(path) }.map_err(|e| fail(&e)),
        Err(e) => return Err(e),
    };
    mac_cpu::check(&binary).map_err(|e| fail(&e))?;
    // SAFETY: loading a plugin runs its code; the plugin host process exists to contain that.
    unsafe {
        let library = LibraryEntry::load_from_path(&binary).map_err(|e| fail(&e))?;
        PluginEntry::load_from(library, &bundle).map_err(|e| fail(&e))
    }
}
