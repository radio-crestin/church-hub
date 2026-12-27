//! Native screen sharing: capture a screen or window with the OS's streaming
//! API (capture/), draw it on the projector windows with the GPU (gpu/), and
//! stream it as H.264 through the sidecar to the browser screens (stream/).
//! On Linux the projector windows show the stream too, as the browsers do.

#[cfg(all(test, target_os = "macos"))]
mod bench;
pub mod capture;
pub mod commands;
pub mod frame;
pub mod frame_hub;
#[cfg(not(target_os = "linux"))]
pub mod gpu;
pub mod list_sources;
pub mod log;
pub mod source_id;
pub mod stream;
#[cfg(target_os = "linux")]
pub mod surface_commands;
pub mod thumbnails;

use capture::Capture;
use frame_hub::FrameHub;
use parking_lot::Mutex;
use std::sync::Arc;
use stream::StreamPublisher;

#[cfg(not(target_os = "linux"))]
pub use gpu::surface_commands;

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

#[derive(Default)]
pub struct ScreenCapture {
    pub hub: Arc<FrameHub>,
    pub session: Mutex<Option<CaptureSession>>,
}
