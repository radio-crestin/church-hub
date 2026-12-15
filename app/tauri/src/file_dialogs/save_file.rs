//! Saving one file the app made (a song as PDF, a presentation, an OBS page)
//! where the user picks, through the native save dialog.

use std::path::PathBuf;

use serde::Deserialize;
use tauri::ipc::Request;
use tauri::{Runtime, Window};
use tauri_plugin_dialog::DialogExt;

use super::request::{body_bytes, existing_dir, header_json, validate_extensions};

const REQUEST_HEADER: &str = "x-save-file";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SaveFileRequest {
    suggested_name: String,
    filter_name: String,
    extensions: Vec<String>,
    /// The folder the dialog opens in (the one used last), if it still exists.
    directory: Option<String>,
}

fn parse_request(request: &Request<'_>) -> Result<(Vec<u8>, SaveFileRequest), String> {
    let bytes = body_bytes(request.body())?;
    let save: SaveFileRequest = header_json(request, REQUEST_HEADER)?;
    if save.extensions.is_empty() {
        return Err("no file type to save as".into());
    }
    validate_extensions(&save.extensions)?;
    Ok((bytes, save))
}

/// Only the name: a suggested `../x.pdf` or `..\\x.pdf` can't steer the
/// dialog elsewhere, on any OS.
fn file_name_only(suggested: &str) -> Result<String, String> {
    let name = suggested.rsplit(['/', '\\']).next().unwrap_or_default();
    if name.trim().is_empty() || name == "." || name == ".." {
        return Err(format!("bad file name: {suggested:?}"));
    }
    Ok(name.to_string())
}

/// The picked path, ending in one of the filter's extensions: the first one
/// is added when the name ends in none of them ("1.2", "run.sh").
fn with_allowed_extension(path: PathBuf, extensions: &[String]) -> PathBuf {
    let allowed = path.extension().is_some_and(|extension| {
        extensions
            .iter()
            .any(|e| extension.eq_ignore_ascii_case(e.as_str()))
    });
    if allowed {
        return path;
    }
    let mut name = path.clone().into_os_string();
    name.push(".");
    name.push(&extensions[0]);
    PathBuf::from(name)
}

/// The dialog asked before replacing the name the user typed; a file under
/// the name with the extension added was never asked about (Linux dialogs
/// add none), so it is not replaced.
fn with_extension_checked(picked: PathBuf, extensions: &[String]) -> Result<PathBuf, String> {
    let path = with_allowed_extension(picked.clone(), extensions);
    if path != picked && path.exists() {
        return Err(format!("{} already exists", path.display()));
    }
    Ok(path)
}

/// Opens the save dialog over `window` and writes the request's bytes to the
/// path picked. Returns that path, or `None` when the dialog was dismissed.
#[tauri::command]
pub async fn save_file_with_dialog<R: Runtime>(
    window: Window<R>,
    request: Request<'_>,
) -> Result<Option<String>, String> {
    let (bytes, save) = parse_request(&request)?;
    let extensions: Vec<&str> = save.extensions.iter().map(String::as_str).collect();

    let mut dialog = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_file_name(file_name_only(&save.suggested_name)?)
        .add_filter(&save.filter_name, &extensions);
    if let Some(directory) = existing_dir(save.directory.as_deref()) {
        dialog = dialog.set_directory(directory);
    }

    let Some(picked) = dialog.blocking_save_file() else {
        return Ok(None);
    };
    let path = picked
        .into_path()
        .map_err(|e| format!("bad path picked: {e}"))?;
    let path = with_extension_checked(path, &save.extensions)?;
    std::fs::write(&path, &bytes).map_err(|e| format!("couldn't write {}: {e}", path.display()))?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn exts(list: &[&str]) -> Vec<String> {
        list.iter().map(|e| e.to_string()).collect()
    }

    #[test]
    fn keeps_only_the_suggested_file_name() {
        assert_eq!(file_name_only("../../etc/Măreț.pdf").unwrap(), "Măreț.pdf");
        assert_eq!(file_name_only("..\\..\\x.pdf").unwrap(), "x.pdf");
        assert!(file_name_only("..").is_err());
        assert!(file_name_only("").is_err());
    }

    #[test]
    fn always_ends_in_an_allowed_extension() {
        let pdf = exts(&["pdf"]);
        let saved = |path: &str| with_allowed_extension(PathBuf::from(path), &pdf);
        assert_eq!(saved("/x/Song"), PathBuf::from("/x/Song.pdf"));
        assert_eq!(saved("/x/Song.PDF"), PathBuf::from("/x/Song.PDF"));
        assert_eq!(saved("/x/Song 1.2"), PathBuf::from("/x/Song 1.2.pdf"));
        assert_eq!(saved("/x/run.sh"), PathBuf::from("/x/run.sh.pdf"));
    }

    #[test]
    fn never_replaces_a_file_the_dialog_did_not_ask_about() {
        let dir = std::env::temp_dir().join(format!("save-file-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("Song.pdf"), b"kept").unwrap();
        let pdf = exts(&["pdf"]);
        assert!(with_extension_checked(dir.join("Song"), &pdf).is_err());
        assert!(with_extension_checked(dir.join("Song.pdf"), &pdf).is_ok());
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
