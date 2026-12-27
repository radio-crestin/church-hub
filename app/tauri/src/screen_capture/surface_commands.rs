//! Linux: the projector page always shows the share's stream itself. A window
//! the GPU draws on can't be laid over it on every Linux desktop.

#[tauri::command]
pub fn screen_share_surface_show() -> bool {
    false
}

#[tauri::command]
pub fn screen_share_surface_hide() {}
