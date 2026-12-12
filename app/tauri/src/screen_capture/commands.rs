//! The screen-capture commands the operator UI and the projector pages call.

use super::capture::{self, CaptureOptions};
use super::gpu::fit_quad::ObjectFit;
use super::gpu::share_surface::SurfaceRect;
use super::list_sources::{list_sources, CaptureSource};
use super::log::{log, Level};
use super::source_id::SourceId;
use super::stream::StreamPublisher;
use super::thumbnails::{self, Target, Thumbnail};
use super::{CaptureSession, ScreenCapture};
use crate::domain::AppState;
use tauri::ipc::Channel;
use tauri::{AppHandle, Emitter, Manager, Runtime, State, Window};

/// Emitted when the shared window or screen goes away on its own.
pub const CAPTURE_ENDED_EVENT: &str = "screen-capture-ended";

/// Lists every screen and window at once; their thumbnails then arrive on
/// `on_thumbnail`, one message per source, as each is captured.
#[tauri::command]
pub async fn screen_capture_sources(
    on_thumbnail: Channel<Thumbnail>,
) -> Result<Vec<CaptureSource>, String> {
    let sources = tauri::async_runtime::spawn_blocking(list_sources)
        .await
        .map_err(|e| e.to_string())??;
    thumbnails::stream(sources.iter().map(Target::from).collect(), move |t| {
        let _ = on_thumbnail.send(t);
    });
    Ok(sources)
}

/// The share's default frame rate: the source's own refresh, up to 60.
const DEFAULT_FPS: u32 = 60;

/// Starts capturing `source_id` (replacing any running capture) and
/// streaming it to the sidecar with the ingest `token` from
/// POST /api/screen-share/start.
#[tauri::command]
pub async fn screen_capture_start<R: Runtime>(
    app: AppHandle<R>,
    source_id: String,
    fps: Option<u32>,
    cursor: Option<bool>,
    token: String,
) -> Result<(), String> {
    let source: SourceId = source_id.parse()?;
    let options = CaptureOptions {
        fps: fps.unwrap_or(DEFAULT_FPS),
        cursor: cursor.unwrap_or(true),
    };
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<ScreenCapture<R>>();
        let server_port = app.state::<AppState>().server_port;
        if let Some(previous) = state.session.lock().take() {
            previous.stop();
        }
        let ended_app = app.clone();
        let capture = capture::start(source, options, state.hub.clone(), move |reason| {
            let _ = ended_app.emit(CAPTURE_ENDED_EVENT, reason);
        })?;
        let stream =
            match StreamPublisher::start(state.hub.clone(), server_port, token, options.fps) {
                Ok(stream) => stream,
                Err(e) => {
                    capture.stop();
                    return Err(e);
                }
            };
        *state.session.lock() = Some(CaptureSession { capture, stream });
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn screen_capture_stop<R: Runtime>(app: AppHandle<R>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<ScreenCapture<R>>();
        if let Some(session) = state.session.lock().take() {
            session.stop();
            log(Level::Info, "capture stopped");
        }
        state.surfaces.hide_all();
    })
    .await
    .map_err(|e| e.to_string())
}

/// Called by a projector page showing the share: draws it with the GPU over
/// `rect`. false when it can't (no capture in this app, no GPU): the page
/// shows the stream itself.
#[tauri::command]
pub async fn screen_share_surface_show<R: Runtime>(
    window: Window<R>,
    state: State<'_, ScreenCapture<R>>,
    rect: SurfaceRect,
    object_fit: ObjectFit,
) -> Result<bool, String> {
    if state.session.lock().is_none() {
        return Ok(false);
    }
    state
        .surfaces
        .show(&window, rect, object_fit, state.hub.clone())
}

#[tauri::command]
pub async fn screen_share_surface_hide<R: Runtime>(
    window: Window<R>,
    state: State<'_, ScreenCapture<R>>,
) -> Result<(), String> {
    state.surfaces.hide(window.label());
    Ok(())
}
