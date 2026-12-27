//! The fallback capture: an xcap screenshot of the source at the chosen
//! rate, published only when it changed (so a still slide costs nothing
//! downstream).

use super::end_signal::EndSignal;
use super::{Capture, CaptureOptions};
use crate::screen_capture::frame::{PixelFormat, Pixels};
use crate::screen_capture::frame_hub::FrameHub;
use crate::screen_capture::log::{log, Level};
use crate::screen_capture::source_id::SourceId;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

/// Consecutive failed grabs after which the source counts as gone (the
/// window was closed, the screen unplugged).
const MAX_FAILURES: u32 = 30;

enum Target {
    Monitor(xcap::Monitor),
    Window(xcap::Window),
}

impl Target {
    fn find(source: SourceId) -> Result<Target, String> {
        match source {
            SourceId::Monitor(id) => xcap::Monitor::all()
                .map_err(|e| format!("list screens: {e}"))?
                .into_iter()
                .find(|m| m.id().ok() == Some(id))
                .map(Target::Monitor),
            SourceId::Window(id) => xcap::Window::all()
                .map_err(|e| format!("list windows: {e}"))?
                .into_iter()
                .find(|w| w.id().ok() == Some(id))
                .map(Target::Window),
            #[cfg(target_os = "linux")]
            SourceId::Desktop => None,
        }
        .ok_or_else(|| format!("source {source} is no longer available"))
    }

    fn capture(&self) -> Result<image::RgbaImage, String> {
        match self {
            Target::Monitor(m) => m.capture_image(),
            Target::Window(w) => w.capture_image(),
        }
        .map_err(|e| e.to_string())
    }
}

struct PollCapture {
    stop: Arc<AtomicBool>,
    hub: Arc<FrameHub>,
    end: EndSignal,
}

impl Capture for PollCapture {
    /// Doesn't wait for the thread: a hung app's window can block a grab
    /// forever. The thread ends after its current grab, publishing nothing.
    fn stop(self: Box<Self>) {
        self.end.disarm();
        self.stop.store(true, Ordering::SeqCst);
        self.hub.clear();
    }
}

pub fn start(
    source: SourceId,
    options: CaptureOptions,
    hub: Arc<FrameHub>,
    end: EndSignal,
) -> Result<Box<dyn Capture>, String> {
    let interval = Duration::from_secs_f64(1.0 / options.fps as f64);
    let stop = Arc::new(AtomicBool::new(false));
    let (thread_stop, thread_hub, thread_end) = (stop.clone(), hub.clone(), end.clone());
    // xcap's handles are not Send (Windows HWNDs): the source is found on
    // the capture thread, which reports back whether it could grab it, so a
    // bad source fails in the operator's face rather than silently.
    let (ready_tx, ready_rx) = std::sync::mpsc::channel();
    std::thread::Builder::new()
        .name("screen-capture".into())
        .spawn(move || {
            let target = match Target::find(source).and_then(|t| t.capture().map(|_| t)) {
                Ok(target) => {
                    let _ = ready_tx.send(Ok(()));
                    target
                }
                Err(e) => {
                    let _ = ready_tx.send(Err(e));
                    return;
                }
            };
            run(target, interval, &thread_hub, &thread_stop, &thread_end)
        })
        .map_err(|e| format!("spawn capture thread: {e}"))?;
    ready_rx
        .recv()
        .map_err(|_| "the capture thread ended before starting".to_string())??;
    Ok(Box::new(PollCapture { stop, hub, end }))
}

fn same_as_latest(hub: &FrameHub, data: &[u8]) -> bool {
    hub.latest().is_some_and(|frame| match &frame.pixels {
        Pixels::Cpu { data: latest, .. } => latest[..] == *data,
        #[allow(unreachable_patterns)]
        _ => false,
    })
}

fn run(target: Target, interval: Duration, hub: &FrameHub, stop: &AtomicBool, end: &EndSignal) {
    let mut failures = 0;
    while !stop.load(Ordering::SeqCst) {
        let started = Instant::now();
        let grabbed = target.capture();
        // Stopped during the grab: the hub may already serve the next share.
        if stop.load(Ordering::SeqCst) {
            return;
        }
        match grabbed {
            Ok(image) => {
                failures = 0;
                let (width, height) = image.dimensions();
                let data = image.into_raw();
                if !same_as_latest(hub, &data) {
                    let pixels = Pixels::Cpu {
                        data,
                        stride: width as usize * 4,
                        format: PixelFormat::Rgba,
                    };
                    hub.publish(width, height, started, pixels);
                }
            }
            Err(e) => {
                failures += 1;
                log(Level::Debug, &format!("grab failed ({failures}): {e}"));
                if failures >= MAX_FAILURES {
                    log(Level::Warning, &format!("source lost: {e}"));
                    hub.clear();
                    end.raise(e);
                    return;
                }
            }
        }
        if let Some(rest) = interval.checked_sub(started.elapsed()) {
            std::thread::sleep(rest);
        }
    }
}
