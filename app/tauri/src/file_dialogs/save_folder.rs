//! Saving many files the app made (a song library, one file per song) into
//! a folder the user picks, through the native folder dialog.
//!
//! The body is the files one after another, led by their list:
//! `[u32 big-endian list length][list JSON][bytes of each file, in order]`,
//! the list being `[{ "path": "Category/Song.opensong", "size": 1234 }]`.
//! Each path stays inside the folder picked.

use std::path::{Component, Path, PathBuf};

use serde::Deserialize;
use tauri::ipc::Request;
use tauri::{Runtime, Window};
use tauri_plugin_dialog::DialogExt;

use super::request::{body_bytes, existing_dir, header_json};

const REQUEST_HEADER: &str = "x-save-folder";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SaveFolderRequest {
    title: String,
    directory: Option<String>,
}

#[derive(Deserialize)]
struct FileEntry {
    path: String,
    size: usize,
}

/// The files in the body, each with the path it goes to inside the folder.
fn files_in(body: &[u8]) -> Result<Vec<(PathBuf, &[u8])>, String> {
    let (length, rest) = body.split_first_chunk::<4>().ok_or("no list of files")?;
    let length = u32::from_be_bytes(*length) as usize;
    if length > rest.len() {
        return Err("the list of files is cut short".into());
    }
    let (list, mut bytes) = rest.split_at(length);
    let entries: Vec<FileEntry> =
        serde_json::from_slice(list).map_err(|e| format!("bad list of files: {e}"))?;

    let mut files = Vec::with_capacity(entries.len());
    for entry in entries {
        if entry.size > bytes.len() {
            return Err(format!("{} is cut short", entry.path));
        }
        let (content, rest) = bytes.split_at(entry.size);
        files.push((path_inside(&entry.path)?, content));
        bytes = rest;
    }
    if !bytes.is_empty() {
        return Err("bytes left over after the last file".into());
    }
    Ok(files)
}

/// A name every OS writes as given: no characters Windows refuses, no
/// trailing dot or space (which it drops), no device name like `CON`.
fn writable_everywhere(name: &str) -> bool {
    const RESERVED: [&str; 4] = ["con", "prn", "aux", "nul"];
    let stem = name
        .split('.')
        .next()
        .unwrap_or_default()
        .to_ascii_lowercase();
    let device = RESERVED.contains(&stem.as_str())
        || ((stem.starts_with("com") || stem.starts_with("lpt"))
            && stem.len() == 4
            && stem.as_bytes()[3].is_ascii_digit());
    !device
        && !name.ends_with(['.', ' '])
        && !name
            .chars()
            .any(|c| c.is_control() || matches!(c, '<' | '>' | ':' | '"' | '|' | '?' | '*'))
}

/// A relative path of plain names, so `..`, a root or a drive can't take a
/// file out of the folder picked, on any OS.
fn path_inside(relative: &str) -> Result<PathBuf, String> {
    let bad = || format!("bad file path: {relative:?}");
    let mut path = PathBuf::new();
    for name in relative.split(['/', '\\']) {
        let mut components = Path::new(name).components();
        match (components.next(), components.next()) {
            (Some(Component::Normal(part)), None) if writable_everywhere(name) => path.push(part),
            _ => return Err(bad()),
        }
    }
    if path.as_os_str().is_empty() {
        return Err(bad());
    }
    Ok(path)
}

/// Opens the folder dialog over `window` and writes the body's files into
/// the folder picked (replacing earlier exports). Returns that folder, or
/// `None` when the dialog was dismissed.
#[tauri::command]
pub async fn save_files_to_folder_with_dialog<R: Runtime>(
    window: Window<R>,
    request: Request<'_>,
) -> Result<Option<String>, String> {
    let body = body_bytes(request.body())?;
    let files = files_in(&body)?;
    let save: SaveFolderRequest = header_json(&request, REQUEST_HEADER)?;

    let mut dialog = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title(&save.title);
    if let Some(directory) = existing_dir(save.directory.as_deref()) {
        dialog = dialog.set_directory(directory);
    }
    let Some(picked) = dialog.blocking_pick_folder() else {
        return Ok(None);
    };
    let folder = picked
        .into_path()
        .map_err(|e| format!("bad folder picked: {e}"))?;

    for (relative, content) in files {
        let path = folder.join(relative);
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("couldn't create {}: {e}", parent.display()))?;
        }
        std::fs::write(&path, content)
            .map_err(|e| format!("couldn't write {}: {e}", path.display()))?;
    }
    Ok(Some(folder.to_string_lossy().into_owned()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn body(list: &str, bytes: &[u8]) -> Vec<u8> {
        let mut body = (list.len() as u32).to_be_bytes().to_vec();
        body.extend_from_slice(list.as_bytes());
        body.extend_from_slice(bytes);
        body
    }

    #[test]
    fn reads_each_file_and_where_it_goes() {
        let list = r#"[{"path":"Laudă/Măreț.opensong","size":2},{"path":"B.txt","size":1}]"#;
        let body = body(list, b"abc");
        let files = files_in(&body).unwrap();
        assert_eq!(
            files[0],
            (PathBuf::from("Laudă").join("Măreț.opensong"), &b"ab"[..])
        );
        assert_eq!(files[1], (PathBuf::from("B.txt"), &b"c"[..]));
    }

    #[test]
    fn refuses_a_body_that_does_not_add_up() {
        let list = r#"[{"path":"a","size":5}]"#;
        assert!(files_in(&body(list, b"abc")).is_err());
        assert!(files_in(&body(r#"[{"path":"a","size":1}]"#, b"ab")).is_err());
        assert!(files_in(&[0, 0, 0, 9, b'[']).is_err());
    }

    #[test]
    fn keeps_every_file_inside_the_folder() {
        for bad in [
            "../x",
            "a/../../x",
            "/etc/x",
            "C:\\x",
            "C:x",
            "a//b",
            "",
            "\\\\server\\x",
            "CON.opensong",
            "a/aux",
            "Song.",
            "Song ",
            "a\u{0}b",
            "what?.txt",
        ] {
            assert!(path_inside(bad).is_err(), "{bad:?}");
        }
        assert_eq!(
            path_inside("a\\b.txt").unwrap(),
            PathBuf::from("a").join("b.txt")
        );
    }
}
