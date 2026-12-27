//! What a projector page showing the share calls, to have the GPU draw it.

use super::fit_quad::ObjectFit;
use super::share_surface::{ShareSurfaces, SurfaceRect};
use crate::screen_capture::ScreenCapture;
use tauri::{Runtime, State, Window};

/// Called by a projector page showing the share: draws it with the GPU over
/// `rect`. false when it can't (no capture in this app, no GPU): the page
/// shows the stream itself.
#[tauri::command]
pub async fn screen_share_surface_show<R: Runtime>(
    window: Window<R>,
    capture: State<'_, ScreenCapture>,
    surfaces: State<'_, ShareSurfaces<R>>,
    rect: SurfaceRect,
    object_fit: ObjectFit,
) -> Result<bool, String> {
    if capture.session.lock().is_none() {
        return Ok(false);
    }
    surfaces.show(&window, rect, object_fit, capture.hub.clone())
}

#[tauri::command]
pub async fn screen_share_surface_hide<R: Runtime>(
    window: Window<R>,
    surfaces: State<'_, ShareSurfaces<R>>,
) -> Result<(), String> {
    surfaces.hide(window.label());
    Ok(())
}
