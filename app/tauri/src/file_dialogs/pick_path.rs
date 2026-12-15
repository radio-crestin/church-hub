//! Picking a file or folder whose path goes to the app's server, which does
//! the reading or writing itself (a database import or export, the backup
//! folder, a music folder). Only the path picked reaches the page.

use serde::Deserialize;
use tauri::ipc::Request;
use tauri::{Runtime, Window};
use tauri_plugin_dialog::DialogExt;

use super::request::{existing_dir, header_json, validate_extensions};

const REQUEST_HEADER: &str = "x-pick-path";

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum PickKind {
    /// An existing file to open.
    File,
    /// A folder.
    Folder,
    /// Where to save a new file.
    Save,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PickPathRequest {
    kind: PickKind,
    title: Option<String>,
    directory: Option<String>,
    suggested_name: Option<String>,
    filter_name: Option<String>,
    #[serde(default)]
    extensions: Vec<String>,
}

/// Opens the dialog the request asks for over `window` and returns the path
/// picked, or `None` when it was dismissed.
#[tauri::command]
pub async fn pick_path_with_dialog<R: Runtime>(
    window: Window<R>,
    request: Request<'_>,
) -> Result<Option<String>, String> {
    let pick: PickPathRequest = header_json(&request, REQUEST_HEADER)?;
    validate_extensions(&pick.extensions)?;
    let extensions: Vec<&str> = pick.extensions.iter().map(String::as_str).collect();

    let mut dialog = window.dialog().file().set_parent(&window);
    if let Some(title) = &pick.title {
        dialog = dialog.set_title(title);
    }
    if let Some(directory) = existing_dir(pick.directory.as_deref()) {
        dialog = dialog.set_directory(directory);
    }
    if let Some(name) = &pick.suggested_name {
        dialog = dialog.set_file_name(name);
    }
    if !extensions.is_empty() {
        let name = pick.filter_name.as_deref().unwrap_or_default();
        dialog = dialog.add_filter(name, &extensions);
    }

    let picked = match pick.kind {
        PickKind::File => dialog.blocking_pick_file(),
        PickKind::Folder => dialog.blocking_pick_folder(),
        PickKind::Save => dialog.blocking_save_file(),
    };
    picked
        .map(|path| path.into_path().map(|p| p.to_string_lossy().into_owned()))
        .transpose()
        .map_err(|e| format!("bad path picked: {e}"))
}
