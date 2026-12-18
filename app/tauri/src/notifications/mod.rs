//! New chat messages as the system's notifications (client
//! `features/chat/notify`).
//!
//! Windows and Linux send them through `tauri-plugin-notification`. macOS
//! sends them here, through `UNUserNotificationCenter` (`show`): the plugin's
//! notify-rust links `NSUserNotificationCenter`, deprecated since macOS 11,
//! so the plugin is not built for macOS at all (Cargo.toml). That center
//! needs the user's authorization: `permission` asks it, on the user's tap in
//! the client. It also aborts the app outside a `.app` bundle (`tauri dev`),
//! so there nothing is sent (`available`).
#[cfg(target_os = "macos")]
mod available;
pub mod permission;
#[cfg(target_os = "macos")]
pub mod show;

#[cfg(target_os = "macos")]
use available::notifications_available;
