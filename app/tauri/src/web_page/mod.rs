//! Web pages on the projector: each lies in a web view of its own, in a
//! browser profile apart from the app's, under the app's page of a projector
//! window until the screens show it. The preview, the other screens and the
//! phones get its live picture over the path a shared screen takes
//! (screen_capture/stream), and what a person does on the preview comes back
//! as clicks and keys. The sidecar says what to open (link.rs).

mod blocked_address;
pub mod commands;
mod cut_out;
mod harden;
mod input;
mod layers;
pub mod link;
mod messages;
mod open_page;
mod page_proxy;
mod page_volume;
mod picture;
mod place;
mod projector_windows;
mod section;
#[cfg(target_os = "linux")]
#[path = "linux.rs"]
mod system;
#[cfg(target_os = "macos")]
#[path = "macos.rs"]
mod system;
#[cfg(windows)]
#[path = "windows.rs"]
mod system;

#[cfg(target_os = "macos")]
pub use open_page::process_ended;
pub use open_page::WebPages;
pub use place::keep_pages_of_closing_window;
pub use projector_windows::{projector_windows, DISPLAY_WINDOW_PREFIX};

const LABEL_PREFIX: &str = "web-page-";

/// The label of a page's web view. No capability names it, so no command of
/// the app is ever open to a web page (capabilities/).
pub fn label(page: &str) -> String {
    format!("{LABEL_PREFIX}{page}")
}
