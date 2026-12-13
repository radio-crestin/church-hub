//! Native screen sharing: capture a screen or window with the OS's streaming
//! API (capture/), draw it on the projector windows with the GPU (gpu/), and
//! stream it as H.264 through the sidecar to the browser screens (stream/).

#[cfg(all(test, target_os = "macos"))]
mod bench;
pub mod capture;
pub mod commands;
pub mod frame;
pub mod frame_hub;
pub mod gpu;
pub mod list_sources;
pub mod log;
pub mod source_id;
pub mod stream;
pub mod thumbnails;

use capture::Capture;
use frame_hub::FrameHub;
use gpu::share_surface::ShareSurfaces;
use parking_lot::Mutex;
use std::sync::Arc;
use stream::StreamPublisher;
use tauri::Runtime;

/// The running share: its capture and the stream to the browser screens.
pub struct CaptureSession {
    capture: Box<dyn Capture>,
    stream: StreamPublisher,
}

impl CaptureSession {
    fn stop(self) {
        self.capture.stop();
        self.stream.stop();
    }
}

pub struct ScreenCapture<R: Runtime> {
    pub hub: Arc<FrameHub>,
    pub session: Mutex<Option<CaptureSession>>,
    pub surfaces: ShareSurfaces<R>,
}

impl<R: Runtime> Default for ScreenCapture<R> {
    fn default() -> Self {
        ScreenCapture {
            hub: Arc::new(FrameHub::default()),
            session: Mutex::new(None),
            surfaces: ShareSurfaces::default(),
        }
    }
}
