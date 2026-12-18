//! A hosted plugin's own preset files, and saving new ones.
//!
//! VST3 presets are .vstpreset files in the folders the VST3 spec gives (by vendor and plugin
//! name), so presets saved here show up in DAWs too, and theirs here. CLAP has no preset file
//! format, so its presets are the plugin's state saved in the app's own folder.

use super::protocol::{Format, PluginDescription};
use serde::Serialize;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PresetFile {
    pub name: String,
    pub path: String,
    /// The subfolder it sits in (a category, by convention), when any.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub folder: String,
    /// Where it lives: "user" (this user's, where new ones are saved) or "shared" (all users').
    pub scope: &'static str,
}

const VST3_EXTENSION: &str = "vstpreset";
const CLAP_EXTENSION: &str = "clappreset";

/// Characters a file name can't have, and trailing dots and spaces (Windows).
pub fn file_name(name: &str) -> String {
    let cleaned: String = name.chars().map(|c| if matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|') || c.is_control() { '-' } else { c }).collect();
    cleaned.trim().trim_end_matches(['.', ' ']).to_owned()
}

/// The folders a plugin's presets live in: the user's first (where new ones go).
pub fn folders(plugin: &PluginDescription, app_presets: &Path) -> Vec<(PathBuf, &'static str)> {
    let (vendor, name) = (file_name(&plugin.vendor), file_name(&plugin.name));
    match plugin.format {
        Format::Vst3 => vst3_roots().into_iter().map(|(root, scope)| (root.join(&vendor).join(&name), scope)).collect(),
        Format::Clap => vec![(app_presets.join("clap").join(file_name(&plugin.uid)), "user")],
    }
}

/// VST3's preset locations (the VST 3 SDK's "Preset Locations").
fn vst3_roots() -> Vec<(PathBuf, &'static str)> {
    let home = std::env::var_os("HOME").or_else(|| std::env::var_os("USERPROFILE")).map(PathBuf::from);
    let mut roots = Vec::new();
    #[cfg(target_os = "macos")]
    {
        if let Some(home) = &home {
            roots.push((home.join("Library/Audio/Presets"), "user"));
        }
        roots.push((PathBuf::from("/Library/Audio/Presets"), "shared"));
    }
    #[cfg(target_os = "windows")]
    {
        if let Some(home) = &home {
            roots.push((home.join("Documents\\VST3 Presets"), "user"));
        }
        if let Some(data) = std::env::var_os("PROGRAMDATA").map(PathBuf::from) {
            roots.push((data.join("VST3 Presets"), "shared"));
        }
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        if let Some(home) = &home {
            roots.push((home.join(".vst3/presets"), "user"));
        }
        roots.push((PathBuf::from("/usr/share/vst3/presets"), "shared"));
    }
    roots
}

fn extension(format: Format) -> &'static str {
    match format {
        Format::Vst3 => VST3_EXTENSION,
        Format::Clap => CLAP_EXTENSION,
    }
}

/// Every preset file of the plugin, by name.
pub fn list(plugin: &PluginDescription, app_presets: &Path) -> Vec<PresetFile> {
    let mut found = Vec::new();
    for (folder, scope) in folders(plugin, app_presets) {
        collect(&folder, &folder, scope, extension(plugin.format), 0, &mut found);
    }
    found.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    found
}

fn collect(root: &Path, dir: &Path, scope: &'static str, extension: &str, depth: usize, found: &mut Vec<PresetFile>) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() && depth < 3 {
            collect(root, &path, scope, extension, depth + 1, found);
        } else if path.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case(extension)) {
            let name = path.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
            let folder = path.parent().and_then(|p| p.strip_prefix(root).ok()).map(|p| p.to_string_lossy().into_owned()).unwrap_or_default();
            found.push(PresetFile { name, path: path.to_string_lossy().into_owned(), folder, scope });
        }
    }
}

/// The preset named `name` (case aside), the user's before shared ones.
pub fn find(plugin: &PluginDescription, app_presets: &Path, name: &str) -> Option<PresetFile> {
    let presets = list(plugin, app_presets);
    let matches = |p: &&PresetFile| p.name.eq_ignore_ascii_case(name.trim()) || format!("{}/{}", p.folder, p.name).eq_ignore_ascii_case(name.trim());
    presets.iter().filter(matches).min_by_key(|p| p.scope != "user").cloned()
}

/// Saves `bytes` (the plugin's state as its format stores presets) as the user's preset `name`,
/// replacing one with the same name. Returns the file.
pub fn save(plugin: &PluginDescription, app_presets: &Path, name: &str, bytes: &[u8]) -> Result<PresetFile, String> {
    let file = file_name(name);
    if file.is_empty() {
        return Err("A preset needs a name".into());
    }
    let (folder, scope) = folders(plugin, app_presets).into_iter().next().ok_or("No preset folder on this system")?;
    std::fs::create_dir_all(&folder).map_err(|e| format!("Couldn't create {}: {e}", folder.display()))?;
    let path = folder.join(format!("{file}.{}", extension(plugin.format)));
    std::fs::write(&path, bytes).map_err(|e| format!("Couldn't write {}: {e}", path.display()))?;
    Ok(PresetFile { name: file, path: path.to_string_lossy().into_owned(), folder: String::new(), scope })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn plugin(format: Format) -> PluginDescription {
        PluginDescription {
            format,
            uid: "com.example.verb".into(),
            name: "Verb: Deluxe".into(),
            vendor: "Example".into(),
            version: "1.0".into(),
            category: "reverb".into(),
            features: vec![],
            path: "/x".into(),
            effect: true,
        }
    }

    #[test]
    fn file_names_lose_what_file_systems_refuse() {
        assert_eq!(file_name("Vocal: big/bright?"), "Vocal- big-bright-");
        assert_eq!(file_name("  Hall.  "), "Hall");
    }

    #[test]
    fn clap_presets_are_saved_listed_and_found_by_name() {
        let dir = std::env::temp_dir().join(format!("presets-test-{}", std::process::id()));
        let plugin = plugin(Format::Clap);
        let saved = save(&plugin, &dir, "Lead vocal", b"state").unwrap();
        assert!(saved.path.ends_with("Lead vocal.clappreset"));
        let listed = list(&plugin, &dir);
        assert_eq!(listed.len(), 1);
        assert_eq!(find(&plugin, &dir, "lead VOCAL").unwrap().path, saved.path);
        assert_eq!(std::fs::read(&saved.path).unwrap(), b"state");
        assert!(save(&plugin, &dir, " / ", b"x").is_ok(), "a name of only odd characters still saves");
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn vst3_presets_go_in_the_vendor_and_plugin_folder() {
        let folders = folders(&plugin(Format::Vst3), Path::new("/unused"));
        assert!(folders[0].0.ends_with("Example/Verb- Deluxe"), "{:?}", folders[0].0);
        assert_eq!(folders[0].1, "user");
    }
}
