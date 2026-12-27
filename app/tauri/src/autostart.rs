//! "Open Church Hub when the computer starts" (Settings): a LaunchAgent on
//! macOS, the Run registry key on Windows, an XDG autostart entry on Linux.

use tauri::AppHandle;
use tauri_plugin_autostart::ManagerExt;

/// The entry keeps the name church-hub (the product name up to v0.1.109; the
/// plugin defaults to the current one), so an install that switched it on
/// before the rename still reads it as on and can switch it off.
pub fn plugin<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    let builder = tauri_plugin_autostart::Builder::new().app_name("church-hub");
    #[cfg(target_os = "macos")]
    let builder = builder.macos_launcher(tauri_plugin_autostart::MacosLauncher::LaunchAgent);
    builder.build()
}

#[tauri::command]
pub fn enable_autostart(app: AppHandle) -> Result<(), String> {
    app.autolaunch().enable().map_err(|e| e.to_string())?;
    #[cfg(target_os = "linux")]
    crate::linux_desktop::autostart::quote_path(&app)?;
    Ok(())
}

/// The entry names the app's path, which a new install can change: on macOS a
/// DMG puts "Church Hub.app" beside a church-hub.app from before the rename,
/// which then goes to the Trash; on Linux the app is a file one can move. While
/// autostart is on, point it at the copy that runs. Never from a dev or review
/// build, which share the entry's name.
#[cfg(all(any(target_os = "macos", target_os = "linux"), not(debug_assertions)))]
pub fn refresh_path(app: &AppHandle) {
    if crate::review::data_dir().is_some() {
        return;
    }
    let refreshed = match app.autolaunch().is_enabled() {
        Ok(true) => enable_autostart(app.clone()),
        other => other.map(|_| ()).map_err(|e| e.to_string()),
    };
    if let Err(err) = refreshed {
        let message = format!("[autostart] could not refresh its path: {err}");
        crate::logging::log_line("WARN", &message);
    }
}
