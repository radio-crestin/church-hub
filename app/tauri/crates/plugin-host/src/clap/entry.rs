//! Loading a CLAP file or bundle. On macOS a `.clap` is a bundle: its binary is
//! `Contents/MacOS/<CFBundleExecutable>` (or the only file there), and the plugin's entry is
//! initialized with the bundle's path. Elsewhere the `.clap` is the library itself.

use clack_host::entry::LibraryEntry;
use clack_host::prelude::PluginEntry;
use std::ffi::CString;
use std::path::{Path, PathBuf};

pub fn load(path: &Path) -> Result<PluginEntry, String> {
    let fail = |e: &dyn std::fmt::Display| format!("Couldn't load {}: {e}", path.display());
    let bundle = CString::new(path.to_string_lossy().into_owned()).map_err(|e| fail(&e))?;
    let binary = match binary(path) {
        Ok(binary) => binary,
        // A binary Info.plist and several files: macOS's own bundle reader decides.
        #[cfg(target_os = "macos")]
        Err(_) if path.is_dir() => return unsafe { PluginEntry::load(path) }.map_err(|e| fail(&e)),
        Err(e) => return Err(e),
    };
    // SAFETY: loading a plugin runs its code; the plugin host process exists to contain that.
    unsafe {
        let library = LibraryEntry::load_from_path(&binary).map_err(|e| fail(&e))?;
        PluginEntry::load_from(library, &bundle).map_err(|e| fail(&e))
    }
}

/// The library to load for `path`.
fn binary(path: &Path) -> Result<PathBuf, String> {
    if !path.is_dir() {
        return Ok(path.to_path_buf());
    }
    let folder = path.join("Contents").join("MacOS");
    if let Some(name) = bundle_executable(&path.join("Contents").join("Info.plist")) {
        let binary = folder.join(name);
        if binary.is_file() {
            return Ok(binary);
        }
    }
    let files: Vec<PathBuf> = std::fs::read_dir(&folder)
        .map_err(|e| format!("{} has no Contents/MacOS: {e}", path.display()))?
        .filter_map(|entry| entry.ok().map(|e| e.path()))
        .filter(|p| p.is_file())
        .collect();
    match files.as_slice() {
        [only] => Ok(only.clone()),
        _ => Err(format!("Can't tell which file in {} is the plugin", folder.display())),
    }
}

/// CFBundleExecutable from an XML Info.plist.
fn bundle_executable(plist: &Path) -> Option<String> {
    let text = std::fs::read_to_string(plist).ok()?;
    let key = "<key>CFBundleExecutable</key>";
    let rest = &text[text.find(key)? + key.len()..];
    let start = rest.find("<string>")? + "<string>".len();
    let end = start + rest[start..].find("</string>")?;
    Some(rest[start..end].trim().to_string()).filter(|name| !name.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_bundle_names_its_binary_in_info_plist() {
        let dir = std::env::temp_dir().join(format!("clap-entry-test-{}", std::process::id()));
        let macos = dir.join("Contents").join("MacOS");
        std::fs::create_dir_all(&macos).unwrap();
        std::fs::write(dir.join("Contents").join("Info.plist"), "<plist><dict><key>CFBundleExecutable</key>\n<string>Real</string></dict></plist>").unwrap();
        std::fs::write(macos.join("Real"), b"").unwrap();
        std::fs::write(macos.join("Other"), b"").unwrap();
        assert_eq!(binary(&dir).unwrap(), macos.join("Real"));
        std::fs::remove_file(dir.join("Contents").join("Info.plist")).unwrap();
        assert!(binary(&dir).is_err(), "two files and no Info.plist: can't tell");
        std::fs::remove_file(macos.join("Other")).unwrap();
        assert_eq!(binary(&dir).unwrap(), macos.join("Real"));
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
