//! "Open Church Hub when the computer starts" (tauri-plugin-autostart): the
//! plugin writes the app's path bare, and a folder with a space in it would
//! end it there, so nothing started.

use super::exec_path;
use tauri::{AppHandle, Manager};

/// Quotes the app's path in the entry the plugin has just written.
pub fn quote_path(app: &AppHandle) -> Result<(), String> {
    let path = match &app.env().appimage {
        Some(appimage) => appimage.into(),
        None => std::env::current_exe().map_err(|e| e.to_string())?,
    };
    let entry = dirs::home_dir()
        .ok_or("no home folder")?
        .join(".config/autostart/church-hub.desktop");
    let written = std::fs::read_to_string(&entry).map_err(|e| e.to_string())?;
    let lines: Vec<String> = written
        .lines()
        .map(|line| match line.starts_with("Exec=") {
            true => format!("Exec={}", exec_path(&path.to_string_lossy())),
            false => line.to_string(),
        })
        .collect();
    std::fs::write(&entry, lines.join("\n") + "\n").map_err(|e| e.to_string())
}
