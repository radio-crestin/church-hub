//! Captures the chosen screen or window into the frame hub with the OS's own
//! streaming API: frames arrive when the content changes, at up to the
//! requested rate, at full resolution, and are never copied on macOS.
//!
//! - macOS 12.3+: ScreenCaptureKit (IOSurface frames).
//! - Windows 10 1903+: Windows.Graphics.Capture.
//! - Linux on Wayland, whole screens: PipeWire through the desktop portal.
//! - Everything else (X11, Wayland windows, older systems): polling
//!   screenshots with xcap, publishing only the frames that changed.

pub mod end_signal;
#[cfg(target_os = "macos")]
pub mod macos_buffer;
mod poll;
#[cfg(target_os = "linux")]
mod portal;
#[cfg(target_os = "macos")]
pub(crate) mod sck;
#[cfg(windows)]
mod wgc;

use super::frame_hub::FrameHub;
use super::log::{log, Level};
use super::source_id::SourceId;
use end_signal::EndSignal;
use std::sync::Arc;

/// The error a capture fails with when macOS's screen-recording permission
/// is missing; the operator UI explains how to grant it.
pub const PERMISSION_DENIED: &str = "screen-recording-permission";

pub const MIN_FPS: u32 = 1;
pub const MAX_FPS: u32 = 60;

#[derive(Debug, Clone, Copy)]
pub struct CaptureOptions {
    pub fps: u32,
    pub cursor: bool,
}

/// A running capture.
pub trait Capture: Send {
    /// Stops at once; the backend publishes nothing more afterwards (a
    /// frame already being delivered may still land, then is cleared).
    fn stop(self: Box<Self>);
}

/// Starts capturing `source`; `on_end` runs (once, on a capture thread) if
/// the source goes away on its own, never after `stop`.
pub fn start(
    source: SourceId,
    options: CaptureOptions,
    hub: Arc<FrameHub>,
    on_end: impl FnOnce(String) + Send + 'static,
) -> Result<Box<dyn Capture>, String> {
    let options = CaptureOptions {
        fps: options.fps.clamp(MIN_FPS, MAX_FPS),
        ..options
    };
    let end = EndSignal::new(on_end);
    let capture = native(source, options, &hub, &end)?;
    let capture = match capture {
        Some(capture) => capture,
        None => poll::start(source, options, hub.clone(), end)?,
    };
    log(
        Level::Info,
        &format!("capturing {source} at up to {} fps", options.fps),
    );
    Ok(capture)
}

/// The OS's streaming capture, or None when it isn't available here (the
/// polling fallback then runs). An error is a real failure (e.g. permission
/// denied) that the fallback would hit too.
#[allow(unused_variables)]
fn native(
    source: SourceId,
    options: CaptureOptions,
    hub: &Arc<FrameHub>,
    end: &EndSignal,
) -> Result<Option<Box<dyn Capture>>, String> {
    #[cfg(target_os = "macos")]
    if sck::available() {
        return sck::start(source, options, hub.clone(), end.clone()).map(Some);
    }
    #[cfg(windows)]
    match wgc::start(source, options, hub.clone(), end.clone()) {
        Ok(capture) => return Ok(Some(capture)),
        Err(e) => log(
            Level::Warning,
            &format!("Windows.Graphics.Capture failed, polling instead: {e}"),
        ),
    }
    #[cfg(target_os = "linux")]
    if portal::available(source) {
        match portal::start(source, hub.clone(), end.clone()) {
            Ok(capture) => return Ok(Some(capture)),
            Err(e) => log(
                Level::Warning,
                &format!("PipeWire capture failed, polling instead: {e}"),
            ),
        }
    }
    Ok(None)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    /// Needs a desktop session (and on macOS the screen-recording
    /// permission): `cargo test -- --ignored`.
    #[test]
    #[ignore]
    fn captures_the_first_screen_into_the_hub() {
        let monitor = xcap::Monitor::all().unwrap().remove(0);
        let source = SourceId::Monitor(monitor.id().unwrap());
        let hub = Arc::new(FrameHub::default());
        let options = CaptureOptions {
            fps: 30,
            cursor: true,
        };
        let capture = start(source, options, hub.clone(), |_| {}).unwrap();
        let frame = hub.wait_newer(0, Duration::from_secs(5)).expect("a frame");
        assert!(frame.width >= monitor.width().unwrap());
        capture.stop();
        assert!(hub.latest().is_none(), "stop clears the hub");
    }

    #[test]
    fn an_unknown_source_fails_at_start() {
        let hub = Arc::new(FrameHub::default());
        let options = CaptureOptions {
            fps: 30,
            cursor: true,
        };
        let result = start(SourceId::Window(u32::MAX), options, hub, |_| {});
        assert!(result.is_err());
    }
}
