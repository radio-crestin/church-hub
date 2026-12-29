//! Every projector window as it opens: a web page can lie under its page from
//! then on, and one that waited for a projector goes there.

use super::place::gather_in_new_window;
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{Manager, Webview, Wry};

/// How the app names its projector windows (openDisplayWindow.ts).
pub const DISPLAY_WINDOW_PREFIX: &str = "display-";

pub fn projector_windows() -> TauriPlugin<Wry> {
    Builder::new("projector-windows")
        .on_webview_ready(|webview| {
            if webview.label().starts_with(DISPLAY_WINDOW_PREFIX) {
                let app = webview.app_handle().clone();
                let _ = app.run_on_main_thread(move || prepare(&webview));
            }
        })
        .build()
}

fn prepare(webview: &Webview) {
    #[cfg(target_os = "linux")]
    if let Some(window) = webview.app_handle().get_webview_window(webview.label()) {
        if let Err(e) = crate::page_overlay::hold_app_page(&window) {
            println!("[web-page] {} can't hold web pages: {e}", webview.label());
        }
    }
    gather_in_new_window(webview);
}
