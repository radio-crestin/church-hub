//! Linux on Wayland, whole screens: a PipeWire screencast through the
//! desktop portal (xcap's video recorder), instead of one portal screenshot
//! per frame. X11 and windows use the polling fallback.

use super::end_signal::EndSignal;
use super::Capture;
use crate::screen_capture::frame::{PixelFormat, Pixels};
use crate::screen_capture::frame_hub::FrameHub;
use crate::screen_capture::log::{log, Level};
use crate::screen_capture::source_id::SourceId;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

const WAIT_STEP: Duration = Duration::from_millis(250);

pub fn available(source: SourceId) -> bool {
    matches!(source, SourceId::Monitor(_)) && std::env::var_os("WAYLAND_DISPLAY").is_some()
}

struct PortalCapture {
    stop: Arc<AtomicBool>,
    hub: Arc<FrameHub>,
    end: EndSignal,
}

impl Capture for PortalCapture {
    fn stop(self: Box<Self>) {
        self.end.disarm();
        self.stop.store(true, Ordering::SeqCst);
        self.hub.clear();
    }
}

pub fn start(
    source: SourceId,
    hub: Arc<FrameHub>,
    end: EndSignal,
) -> Result<Box<dyn Capture>, String> {
    let SourceId::Monitor(id) = source else {
        return Err("PipeWire captures whole screens only".into());
    };
    let stop = Arc::new(AtomicBool::new(false));
    let (thread_stop, thread_hub, thread_end) = (stop.clone(), hub.clone(), end.clone());
    let (ready_tx, ready_rx) = std::sync::mpsc::channel();
    // xcap's monitor handle is not Send: the recorder lives on its thread.
    std::thread::Builder::new()
        .name("screen-capture-pipewire".into())
        .spawn(move || {
            let started = xcap::Monitor::all()
                .map_err(|e| e.to_string())
                .and_then(|all| {
                    all.into_iter()
                        .find(|m| m.id().ok() == Some(id))
                        .ok_or_else(|| format!("source {source} is no longer available"))
                })
                .and_then(|monitor| monitor.video_recorder().map_err(|e| e.to_string()))
                .and_then(|(recorder, frames)| {
                    recorder.start().map_err(|e| e.to_string())?;
                    Ok((recorder, frames))
                });
            let (recorder, frames) = match started {
                Ok(started) => {
                    let _ = ready_tx.send(Ok(()));
                    started
                }
                Err(e) => {
                    let _ = ready_tx.send(Err(e));
                    return;
                }
            };
            while !thread_stop.load(Ordering::SeqCst) {
                match frames.recv_timeout(WAIT_STEP) {
                    Ok(frame) => {
                        if thread_stop.load(Ordering::SeqCst) {
                            break;
                        }
                        let pixels = Pixels::Cpu {
                            stride: frame.width as usize * 4,
                            data: frame.raw,
                            format: PixelFormat::Rgba,
                        };
                        thread_hub.publish(frame.width, frame.height, Instant::now(), pixels);
                    }
                    Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {}
                    Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => {
                        log(Level::Warning, "the PipeWire screencast ended");
                        thread_hub.clear();
                        thread_end.raise("the screencast ended".into());
                        break;
                    }
                }
            }
            let _ = recorder.stop();
        })
        .map_err(|e| format!("spawn PipeWire thread: {e}"))?;
    ready_rx
        .recv()
        .map_err(|_| "the PipeWire thread ended before starting".to_string())??;
    Ok(Box::new(PortalCapture { stop, hub, end }))
}
