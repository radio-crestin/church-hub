//! A page's live picture for the preview, the other screens and the phones:
//! taken from the web view itself, only while someone watches, and sent the
//! way a shared screen is (screen_capture/stream).

use super::section::Section;
use super::system;
use crate::screen_capture::frame::Pixels;
use crate::screen_capture::frame_hub::FrameHub;
use crate::screen_capture::stream::{Ingest, StreamPublisher};
use parking_lot::Mutex;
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

/// The whole page goes to who works it; its section, once it has one, to every
/// other screen: nothing beside it leaves this computer for them.
pub struct Picture {
    stop: Arc<AtomicBool>,
    section: Arc<Mutex<Option<Section>>>,
    streams: [StreamPublisher; 2],
}

impl Picture {
    pub fn start(
        webview: Webview,
        server_port: u16,
        page: &str,
        token: String,
    ) -> Result<Picture, String> {
        let publish = |what: &str| {
            let hub = Arc::new(FrameHub::default());
            let ingest = Ingest {
                path: format!("/api/web-pages/{page}/{what}"),
                token: token.clone(),
            };
            StreamPublisher::start(hub.clone(), server_port, ingest, FPS)
                .map(|stream| (hub, stream))
        };
        let (whole, whole_stream) = publish("ingest")?;
        let (part, part_stream) = publish("ingest-section")?;
        let stop = Arc::new(AtomicBool::new(false));
        let section = Arc::new(Mutex::new(None));
        let (thread_stop, thread_section) = (stop.clone(), section.clone());
        std::thread::Builder::new()
            .name("web-page-picture".into())
            .spawn(move || take_pictures(&webview, &whole, &part, &thread_section, &thread_stop))
            .map_err(|e| e.to_string())?;
        Ok(Picture {
            stop,
            section,
            streams: [whole_stream, part_stream],
        })
    }

    pub fn show_section(&self, section: Option<Section>) {
        *self.section.lock() = section;
    }

    pub fn stop(self) {
        self.stop.store(true, Ordering::SeqCst);
        for stream in self.streams {
            stream.stop();
        }
    }
}

fn take_pictures(
    webview: &Webview,
    whole: &FrameHub,
    part: &FrameHub,
    section: &Mutex<Option<Section>>,
    stop: &AtomicBool,
) {
    let every = Duration::from_secs_f64(1.0 / FPS as f64);
    while !stop.load(Ordering::SeqCst) {
        let of_part = section.lock().and_then(|cut| {
            let width = part.wanted_width()?;
            Some((f64::from(width) / cut.width).ceil() as u32)
        });
        let of_whole = whole.wanted_width();
        for (hub, wanted) in [(whole, of_whole), (part, of_part)] {
            // Nobody watches: whoever does next never gets a picture from before.
            if wanted.is_none() && hub.latest().is_some() {
                hub.clear();
            }
        }
        let width = match (of_whole, of_part) {
            (None, None) => {
                std::thread::sleep(IDLE_WAIT);
                continue;
            }
            // As wide as it is.
            (Some(0), _) | (_, Some(0)) => 0,
            (whole, part) => whole.max(part).unwrap_or(0),
        };
        let started = Instant::now();
        let (sender, taken) = mpsc::channel();
        let asked = system::take_picture(webview, width, false, move |picture| {
            let _ = sender.send(picture);
        });
        if let Err(e) = asked {
            println!("[web-page] no picture: {e}");
            return;
        }
        if let Ok(Some(picture)) = taken.recv_timeout(TAKEN_WITHIN) {
            let cut = section.lock().filter(|_| of_part.is_some());
            if let Some(cut) = cut.and_then(|cut| cut_out(&picture, cut)) {
                publish(part, cut, started);
            }
            if of_whole.is_some() {
                publish(whole, picture, started);
            }
        }
        std::thread::sleep(every.saturating_sub(started.elapsed()));
    }
}

/// A page that stands still sends nothing.
fn publish(hub: &FrameHub, picture: Taken, started: Instant) {
    if !shows_the_same(hub, &picture) {
        hub.publish(picture.width, picture.height, started, picture.pixels);
    }
}

/// The section of a picture of the whole page, not a line of what is beside it.
fn cut_out(picture: &Taken, section: Section) -> Option<Taken> {
    #[allow(irrefutable_let_patterns)]
    let Pixels::Cpu {
        data,
        stride,
        format,
    } = &picture.pixels
    else {
        return None;
    };
    let between = |from: f64, size: f64, all: u32| {
        let all_of = f64::from(all);
        let from_line = (from * all_of).ceil() as usize;
        from_line..(((from + size) * all_of).floor() as usize).min(all as usize)
    };
    let columns = between(section.x, section.width, picture.width);
    let rows = between(section.y, section.height, picture.height);
    if columns.is_empty() || rows.is_empty() {
        return None;
    }
    let (width, height) = (columns.len(), rows.len());
    let mut cut = Vec::with_capacity(width * height * 4);
    for row in rows {
        let start = row * stride;
        cut.extend_from_slice(&data[start + columns.start * 4..start + columns.end * 4]);
    }
    Some(Taken {
        width: width as u32,
        height: height as u32,
        pixels: Pixels::Cpu {
            data: cut,
            stride: width * 4,
            format: *format,
        },
    })
}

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
