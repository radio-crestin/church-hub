//! New chat messages as the system's notifications (client
//! `features/chat/notify`), sent by `tauri-plugin-notification`.
//!
//! On macOS its notify-rust goes through `UNUserNotificationCenter` (the
//! `preview-macos-un` feature, Cargo.toml), not the `NSUserNotificationCenter`
//! deprecated since macOS 11. That center needs the user's authorization,
//! which the plugin's desktop commands never ask for: `permission` asks it,
//! on the user's tap in the client. It also aborts the app outside a `.app`
//! bundle (`tauri dev`), so there the plugin is left out (`available`).
mod available;
pub mod permission;

pub use available::notifications_available;
