//! The link that started the phone app: an invite tapped while it was closed.
//! On Android the deep-link plugin has it (`getCurrent`); on an iPhone tao
//! drops it before 0.38 (Tauri 2.13), so `ios` keeps it for the page to ask.
//! Remove this with that update.

#[cfg(target_os = "ios")]
mod ios;

use std::sync::Mutex;

#[cfg(target_os = "ios")]
pub use ios::keep_launch_link;

static LAUNCH_LINK: Mutex<Option<String>> = Mutex::new(None);

/// The link this run of the app was started with, where the plugin can't
/// say it; none otherwise.
#[tauri::command]
pub fn launch_link() -> Option<String> {
    LAUNCH_LINK.lock().ok()?.clone()
}
