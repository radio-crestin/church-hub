//! Church Hub among the computer's apps. An AppImage is one file the desktop
//! knows nothing of, so on each start the app writes its own entry: its name,
//! its icon and where the file is now. The desktop's permission windows (keys,
//! a shared screen) name the app from it, and a presentation's "Open with"
//! lists it. With the file gone, `TryExec` hides the entry.

use super::exec_path;
use std::path::Path;
use std::process::{Command, Stdio};
use tauri::{AppHandle, Manager};

/// The app's id for the desktop: its entry's file name.
pub const APP_ID: &str = "com.church-hub";
const ICON: &[u8] = include_bytes!("../../icons/128x128.png");

/// Writes the entry when the app runs from an AppImage and what is there
/// differs; anything else (a build of the code, a package) is not its to list.
pub fn write(app: &AppHandle) {
    let (Some(appimage), Some(data)) = (app.env().appimage, dirs::data_dir()) else {
        return;
    };
    if let Err(err) = write_in(&data, &appimage.to_string_lossy()) {
        let message = format!("[menu] could not write the app's entry: {err}");
        crate::logging::log_line("WARN", &message);
    }
}

fn write_in(data: &Path, appimage: &str) -> std::io::Result<()> {
    let icons = data.join("icons/hicolor/128x128/apps");
    let icon = icons.join(format!("{APP_ID}.png"));
    let entries = data.join("applications");
    let entry = entries.join(format!("{APP_ID}.desktop"));
    let text = format!(
        "[Desktop Entry]\n\
         Type=Application\n\
         Name=Church Hub\n\
         Exec={} %f\n\
         TryExec={appimage}\n\
         Icon={}\n\
         Categories=AudioVideo;\n\
         MimeType=application/vnd.openxmlformats-officedocument.presentationml.presentation;\n\
         StartupWMClass=church-hub\n",
        exec_path(appimage),
        icon.display(),
    );
    if icon.exists() && std::fs::read_to_string(&entry).is_ok_and(|there| there == text) {
        return Ok(());
    }
    std::fs::create_dir_all(&icons)?;
    std::fs::write(&icon, ICON)?;
    std::fs::create_dir_all(&entries)?;
    std::fs::write(&entry, text)?;
    // Only "Open with" needs it; a desktop without the tool still lists the app.
    let _ = Command::new("update-desktop-database")
        .arg(&entries)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status();
    Ok(())
}
