use mac_usernotifications::Notification;
use tauri::{AppHandle, Emitter};

use super::notifications_available;

/// What the main window hears when a notification of its is clicked: the
/// notification's `id`.
const CLICKED: &str = "notification-clicked";

/// Shows a notification through `UNUserNotificationCenter`; a newer one of the
/// same `id` replaces it. A click on it is told to the main window
/// (`notification-clicked`), which brings itself forward.
///
/// Sent through the crate's async API on the async runtime: its blocking one
/// (what notify-rust calls) gives up unless the main thread is idle that
/// instant, which a busy app's often isn't.
#[tauri::command]
pub fn show_notification(
    app: AppHandle,
    id: i32,
    title: String,
    body: String,
    sound: Option<String>,
) {
    if !notifications_available() {
        return;
    }
    let notification = Notification::new()
        .id(&id.to_string())
        .title(title)
        .message(body)
        .maybe_sound(sound);
    tauri::async_runtime::spawn(async move {
        let shown = match notification.send().await {
            Ok(shown) => shown,
            Err(error) => {
                println!("[notifications] could not show a notification: {error}");
                return;
            }
        };
        // An error here is a newer notification of the same id replacing it.
        if let Ok(response) = shown.response().await {
            if response.is_default_action() {
                if let Err(error) = app.emit_to("main", CLICKED, id) {
                    println!("[notifications] could not report a click: {error}");
                }
            }
        }
    });
}
