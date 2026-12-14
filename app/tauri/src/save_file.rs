//! Saving a file the app made (a song as PDF, a presentation, a backup)
//! where the user picks, through the native save dialog.
//!
//! The page hands over only the bytes and a suggested name; the dialog opens
//! here, and the file is written only to the path the user picked. So no
//! window needs the dialog or fs plugin's permissions, and a page can never
//! choose a path itself.

use std::path::{Path, PathBuf};

use serde::Deserialize;
use tauri::ipc::{CapabilityBuilder, InvokeBody, Request};
use tauri::{Manager, Runtime, Window};
use tauri_plugin_dialog::DialogExt;

/// Header carrying the request's JSON (percent-encoded: headers are ASCII).
const REQUEST_HEADER: &str = "x-save-file";
/// Larger than any song, presentation or library export the app makes.
const MAX_FILE_BYTES: usize = 512 * 1024 * 1024;
const PERMISSION: &str = "allow-save-file-with-dialog";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SaveFileRequest {
    suggested_name: String,
    filter_name: String,
    extensions: Vec<String>,
    /// The folder the dialog opens in (the one used last), if it still exists.
    directory: Option<String>,
}

/// The file's bytes: the raw body, or a JSON array of them when the window's
/// IPC fell back to postMessage, which serializes the body.
fn file_bytes(body: &InvokeBody) -> Result<Vec<u8>, String> {
    match body {
        InvokeBody::Raw(bytes) => Ok(bytes.clone()),
        InvokeBody::Json(value @ serde_json::Value::Array(_)) => {
            serde_json::from_value(value.clone()).map_err(|e| format!("bad file bytes: {e}"))
        }
        InvokeBody::Json(_) => Err("the file's bytes are missing".into()),
    }
}

fn parse_request(request: &Request<'_>) -> Result<(Vec<u8>, SaveFileRequest), String> {
    let bytes = file_bytes(request.body())?;
    if bytes.is_empty() || bytes.len() > MAX_FILE_BYTES {
        return Err(format!("a file of {} bytes can't be saved", bytes.len()));
    }
    let header = request
        .headers()
        .get(REQUEST_HEADER)
        .and_then(|value| value.to_str().ok())
        .ok_or("the save request is missing")?;
    let json = percent_encoding::percent_decode_str(header)
        .decode_utf8()
        .map_err(|e| format!("the save request is not UTF-8: {e}"))?;
    let save: SaveFileRequest =
        serde_json::from_str(&json).map_err(|e| format!("bad save request: {e}"))?;
    validate_extensions(&save.extensions)?;
    Ok((bytes, save))
}

fn validate_extensions(extensions: &[String]) -> Result<(), String> {
    let valid = |ext: &String| {
        (1..=10).contains(&ext.len()) && ext.chars().all(|c| c.is_ascii_alphanumeric())
    };
    if extensions.is_empty() || !extensions.iter().all(valid) {
        return Err(format!("bad file types: {extensions:?}"));
    }
    Ok(())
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
    if let Some(directory) = save.directory.as_deref().map(Path::new) {
        if directory.is_dir() {
            dialog = dialog.set_directory(directory);
        }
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

/// The song and page windows load the app from its own server, a remote
/// origin to the shell: they may save only when on that server's port.
pub fn allow_from_app_server<R: Runtime>(app: &impl Manager<R>, port: u16) -> tauri::Result<()> {
    app.add_capability(
        CapabilityBuilder::new("app-server-save-file")
            .remote(format!("http://127.0.0.1:{port}"))
            .remote(format!("http://localhost:{port}"))
            .windows(["song-*", "page-*"])
            .permission(PERMISSION),
    )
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

    /// Who may call the command, as the shell's ACL decides: an empty
    /// request is let through to the command (which refuses it) or refused
    /// by the ACL first.
    fn ask_to_save(label: &str, page: &str) -> String {
        use tauri::test::{get_ipc_response, mock_builder, INVOKE_KEY};
        use tauri::webview::InvokeRequest;
        use tauri::{WebviewUrl, WebviewWindowBuilder};

        let app = mock_builder()
            .invoke_handler(tauri::generate_handler![save_file_with_dialog])
            .build(tauri::generate_context!(test = true))
            .expect("the app builds");
        allow_from_app_server(&app, 3001).expect("the capability is added");
        let url = page.parse().unwrap();
        let window = WebviewWindowBuilder::new(&app, label, WebviewUrl::External(url))
            .build()
            .unwrap();
        let request = InvokeRequest {
            cmd: "save_file_with_dialog".into(),
            callback: tauri::ipc::CallbackFn(0),
            error: tauri::ipc::CallbackFn(1),
            url: page.parse().unwrap(),
            body: InvokeBody::default(),
            headers: Default::default(),
            invoke_key: INVOKE_KEY.into(),
        };
        get_ipc_response(&window, request)
            .expect_err("an empty request is refused")
            .to_string()
    }

    #[test]
    fn song_and_page_windows_on_the_app_server_may_save() {
        for label in ["song-12", "page-songs"] {
            let refusal = ask_to_save(label, "http://127.0.0.1:3001/songs/12");
            assert!(refusal.contains("bytes are missing"), "{label}: {refusal}");
        }
    }

    #[test]
    fn other_local_servers_and_windows_may_not() {
        for (label, page) in [
            ("song-12", "http://127.0.0.1:4444/"),
            ("song-12", "http://localhost:8080/"),
            ("display-1", "http://127.0.0.1:3001/screen/1"),
        ] {
            let refusal = ask_to_save(label, page);
            assert!(refusal.contains("not allowed"), "{label} {page}: {refusal}");
        }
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

    #[test]
    fn takes_the_bytes_from_either_ipc() {
        assert_eq!(
            file_bytes(&InvokeBody::Raw(vec![37, 80])).unwrap(),
            vec![37, 80]
        );
        let json = InvokeBody::Json(serde_json::json!([37, 80]));
        assert_eq!(file_bytes(&json).unwrap(), vec![37, 80]);
        assert!(file_bytes(&InvokeBody::Json(serde_json::json!({}))).is_err());
    }

    #[test]
    fn refuses_odd_file_types() {
        assert!(validate_extensions(&exts(&["pdf", "docx"])).is_ok());
        assert!(validate_extensions(&[]).is_err());
        assert!(validate_extensions(&exts(&["p/df"])).is_err());
    }
}
