use serde::Serialize;

/// The client's `SystemNotificationState`, as the web's `NotificationPermission`
/// names it, and `unsupported` where none can be sent.
#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "lowercase")]
// Windows and Linux answer only `Granted`.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub enum NotificationPermission {
    Granted,
    Denied,
    Default,
    Unsupported,
}

/// Whether this app may show the system's notifications, without asking.
#[tauri::command]
pub async fn notification_permission() -> NotificationPermission {
    imp::read().await
}

/// Asks the user, the first time, whether this app may show the system's
/// notifications; later, the answer they gave.
#[tauri::command]
pub async fn request_notification_permission() -> NotificationPermission {
    imp::request().await
}

/// macOS: `UNUserNotificationCenter`'s authorization.
#[cfg(target_os = "macos")]
mod imp {
    use mac_usernotifications::{get_notification_settings, request_auth, AuthorizationStatus};

    use super::NotificationPermission;
    use crate::notifications::notifications_available;

    pub async fn read() -> NotificationPermission {
        if !notifications_available() {
            return NotificationPermission::Unsupported;
        }
        match get_notification_settings().await {
            Ok(settings) => match settings.authorization_status {
                AuthorizationStatus::NotDetermined => NotificationPermission::Default,
                AuthorizationStatus::Denied => NotificationPermission::Denied,
                AuthorizationStatus::Authorized
                | AuthorizationStatus::Provisional
                | AuthorizationStatus::Ephemeral => NotificationPermission::Granted,
                AuthorizationStatus::Unknown => NotificationPermission::Unsupported,
            },
            Err(error) => {
                println!("[notifications] could not read the authorization: {error}");
                NotificationPermission::Unsupported
            }
        }
    }

    pub async fn request() -> NotificationPermission {
        if !notifications_available() {
            return NotificationPermission::Unsupported;
        }
        match request_auth().await {
            Ok(true) => NotificationPermission::Granted,
            Ok(false) => NotificationPermission::Denied,
            Err(error) => {
                println!("[notifications] could not ask for the authorization: {error}");
                NotificationPermission::Unsupported
            }
        }
    }
}

/// Windows and Linux: no authorization to ask for.
#[cfg(not(target_os = "macos"))]
mod imp {
    use super::NotificationPermission;

    pub async fn read() -> NotificationPermission {
        NotificationPermission::Granted
    }

    pub async fn request() -> NotificationPermission {
        NotificationPermission::Granted
    }
}
