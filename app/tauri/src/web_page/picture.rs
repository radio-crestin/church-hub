//! A page's live picture for the preview, the other screens and the phones:
//! taken from the web view itself, only while someone watches, and sent the
//! way a shared screen is (screen_capture/stream).

use super::system;
use crate::screen_capture::frame::Pixels;
use crate::screen_capture::frame_hub::FrameHub;
use crate::screen_capture::stream::{Ingest, StreamPublisher};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc};
use std::time::{Duration, Instant};
use tauri::Webview;

/// Linux sends JPEG pictures, which come ten times a second at most.
const FPS: u32 = if cfg!(target_os = "linux") { 10 } else { 30 };
const IDLE_WAIT: Duration = Duration::from_millis(100);
/// A page that is busy answers late; one that is gone never does.
const TAKEN_WITHIN: Duration = Duration::from_secs(2);

/// One picture of a page.
pub struct Taken {
    pub width: u32,
    pub height: u32,
    pub pixels: Pixels,
}

pub struct Picture {
    stop: Arc<AtomicBool>,
    stream: StreamPublisher,
}

impl Picture {
    pub fn start(
        webview: Webview,
        server_port: u16,
        page: &str,
        token: String,
    ) -> Result<Picture, String> {
        let hub = Arc::new(FrameHub::default());
        let ingest = Ingest {
            path: format!("/api/web-pages/{page}/ingest"),
            token,
        };
        let stream = StreamPublisher::start(hub.clone(), server_port, ingest, FPS)?;
        let stop = Arc::new(AtomicBool::new(false));
        let thread_stop = stop.clone();
        std::thread::Builder::new()
            .name("web-page-picture".into())
            .spawn(move || take_pictures(&webview, &hub, &thread_stop))
            .map_err(|e| e.to_string())?;
        Ok(Picture { stop, stream })
    }

    pub fn stop(self) {
        self.stop.store(true, Ordering::SeqCst);
        self.stream.stop();
    }
}

fn take_pictures(webview: &Webview, hub: &FrameHub, stop: &AtomicBool) {
    let every = Duration::from_secs_f64(1.0 / FPS as f64);
    while !stop.load(Ordering::SeqCst) {
        let Some(width) = hub.wanted_width() else {
            // Nobody watches: whoever does next never gets a picture from before.
            if hub.latest().is_some() {
                hub.clear();
            }
            std::thread::sleep(IDLE_WAIT);
            continue;
        };
        let started = Instant::now();
        let (sender, taken) = mpsc::channel();
        let asked = system::take_picture(webview, width, move |picture| {
            let _ = sender.send(picture);
        });
        if asked.is_err() {
            return;
        }
        if let Ok(Some(picture)) = taken.recv_timeout(TAKEN_WITHIN) {
            if !shows_the_same(hub, &picture) {
                hub.publish(picture.width, picture.height, started, picture.pixels);
            }
        }
        std::thread::sleep(every.saturating_sub(started.elapsed()));
    }
}

/// A page that stands still sends nothing.
fn shows_the_same(hub: &FrameHub, picture: &Taken) -> bool {
    let Some(latest) = hub.latest() else {
        return false;
    };
    #[allow(irrefutable_let_patterns)]
    let (Pixels::Cpu { data: before, .. }, Pixels::Cpu { data: now, .. }) =
        (&latest.pixels, &picture.pixels)
    else {
        return false;
    };
    latest.width == picture.width && latest.height == picture.height && before == now
}
