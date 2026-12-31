//! How loud a web page plays. No system's web view has a volume of its own, so
//! a script in the page turns down all it plays (page_volume.js); sound on and
//! off is the web view's (system::set_sound).

use tauri::Webview;

/// Runs in every frame before the page's own scripts.
pub const VOLUME_SCRIPT: &str = include_str!("page_volume.js");

/// A page that goes elsewhere starts at its full volume: it is told again then.
pub fn set_volume(page: &Webview, percent: f64) -> tauri::Result<()> {
    page.eval(format!("window.__churchHubVolume?.({})", percent / 100.0))
}
