//! How a web page's view is made: it goes on under the slides, saves nothing, is
//! given no permission, and never opens a window over the projector, where only a
//! click on that computer would close it (page_script.js).

use super::page_volume::VOLUME_SCRIPT;
use tauri::utils::config::BackgroundThrottlingPolicy;
use tauri::webview::{PermissionResponse, WebviewBuilder};
use tauri::{Url, WebviewUrl};

pub fn page_view(label: &str, url: Url) -> WebviewBuilder<tauri::Wry> {
    let view = WebviewBuilder::new(label, WebviewUrl::External(url))
        // It goes on under the slides: a video, a page that updates itself.
        .background_throttling(BackgroundThrottlingPolicy::Disabled)
        .focused(false)
        .devtools(false)
        .disable_drag_drop_handler()
        .initialization_script_for_all_frames(PAGE_SCRIPT)
        .initialization_script_for_all_frames(VOLUME_SCRIPT)
        .on_download(|_, _| false)
        .on_permission_request(|_, _| PermissionResponse::Deny);
    // Under the name of a browser it isn't, Google takes it for a robot. A Mac's own
    // names none: sites take that for one too old.
    #[cfg(target_os = "macos")]
    let view = match super::system::safari_name() {
        Some(name) => view.user_agent(&name),
        None => view,
    };
    view
}

/// Runs in every frame before the page's own scripts.
const PAGE_SCRIPT: &str = include_str!("page_script.js");
