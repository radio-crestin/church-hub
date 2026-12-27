//! Where the OS can't scale a screenshot for us (Linux, macOS before 14):
//! xcap's full-size screenshots, shrunk on the CPU one after another.

use super::data_url::jpeg_data_url;
use super::{Found, Target, THUMB_SIZE};
use crate::screen_capture::frame::PixelFormat;
use crate::screen_capture::log::{log, Level};
use crate::screen_capture::source_id::SourceId;
use crate::screen_capture::stream::scale::fit_even;
use std::sync::mpsc;

pub fn capture_all(targets: &[Target], tx: &mpsc::Sender<Found>) {
    let (targets, tx) = (targets.to_vec(), tx.clone());
    // xcap's handles are not Send, so this thread lists them itself; a
    // capture that never returns only keeps this thread, never the picker.
    let spawned = std::thread::Builder::new()
        .name("screen-capture-thumbnails-xcap".into())
        .spawn(move || {
            let monitors = xcap::Monitor::all().unwrap_or_default();
            let windows = xcap::Window::all().unwrap_or_default();
            for target in targets {
                let image = match target.source {
                    SourceId::Monitor(id) => monitors
                        .iter()
                        .find(|m| m.id().ok() == Some(id))
                        .map(|m| m.capture_image()),
                    SourceId::Window(id) => windows
                        .iter()
                        .find(|w| w.id().ok() == Some(id))
                        .map(|w| w.capture_image()),
                    #[cfg(target_os = "linux")]
                    SourceId::Desktop => None,
                };
                let url = match image {
                    Some(Ok(image)) => shrink(&image),
                    Some(Err(e)) => {
                        log(
                            Level::Debug,
                            &format!("thumbnail of {}: {e}", target.source),
                        );
                        None
                    }
                    None => None,
                };
                if tx.send((target.source, url)).is_err() {
                    return; // The picker stopped waiting.
                }
            }
        });
    if let Err(e) = spawned {
        log(Level::Error, &format!("spawn thumbnails thread: {e}"));
    }
}

fn shrink(image: &image::RgbaImage) -> Option<String> {
    let (w, h) = fit_even(image.dimensions(), THUMB_SIZE);
    // A fast area average: a picker shows dozens of these.
    let small = image::imageops::thumbnail(image, w, h);
    jpeg_data_url(small.as_raw(), PixelFormat::Rgba, w, h)
}
