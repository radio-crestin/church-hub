//! Tells the app the title of a sidebar page's webview whenever it changes, so
//! the sidebar can show what the title counts (WhatsApp's "(3) WhatsApp").
//! Open this when a page's sidebar badge does not follow its title.

use serde::Serialize;
use tauri::Emitter;

/// The event the app listens to (sidebar-config/hooks/usePageUnreadCounts.ts).
pub const PAGE_TITLE_EVENT: &str = "custom-page-title";

#[derive(Debug, Clone, Serialize)]
pub struct PageTitle {
    /// The webview's label: `custom-page-<id>` inside the app, `page-<id>` in a window.
    pub label: String,
    pub title: String,
}

/// Sends the app a page's new title. Runs for hidden pages too: they keep
/// running in the background.
pub fn emit_page_title<R: tauri::Runtime>(app: &tauri::AppHandle<R>, label: &str, title: String) {
    let payload = PageTitle {
        label: label.to_string(),
        title,
    };
    if let Err(e) = app.emit(PAGE_TITLE_EVENT, payload) {
        println!("[webview] Failed to send the title of '{label}': {e}");
    }
}
