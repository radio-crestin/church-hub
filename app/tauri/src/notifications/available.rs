use std::{path::Path, sync::OnceLock};

/// Whether the system's notifications can be sent: always, except on macOS
/// outside a `.app` bundle, where `UNUserNotificationCenter` aborts the app
/// ("bundleProxyForCurrentProcess is nil"), as a `tauri dev` binary is.
pub fn notifications_available() -> bool {
    static AVAILABLE: OnceLock<bool> = OnceLock::new();
    *AVAILABLE.get_or_init(|| {
        if !cfg!(target_os = "macos") {
            return true;
        }
        let bundled = std::env::current_exe().is_ok_and(|exe| runs_from_app_bundle(&exe));
        if !bundled {
            println!("[notifications] not running from a .app bundle (tauri dev): chat notifications are off");
        }
        bundled
    })
}

/// `<App>.app/Contents/MacOS/<bin>`, the layout of a bundled macOS app.
fn runs_from_app_bundle(exe: &Path) -> bool {
    exe.parent()
        .filter(|dir| dir.ends_with("Contents/MacOS"))
        .and_then(|dir| dir.parent()?.parent())
        .is_some_and(|app| app.extension().is_some_and(|ext| ext == "app"))
}
