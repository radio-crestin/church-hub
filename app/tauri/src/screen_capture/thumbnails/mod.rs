//! The picker's thumbnails: each source captured straight at thumbnail size
//! where the OS can scale it (ScreenCaptureKit on macOS 14+, GDI on
//! Windows), all at once, and handed to the picker as each one is ready.

mod data_url;
#[cfg(not(windows))]
mod fallback;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod windows;

use super::list_sources::CaptureSource;
use super::log::{log, Level};
use super::source_id::SourceId;
use serde::Serialize;
use std::sync::mpsc;
use std::time::{Duration, Instant};

/// The largest thumbnail; each keeps its source's proportions.
pub const THUMB_SIZE: (u32, u32) = (320, 180);

/// How long the picker waits for a thumbnail. A hung app's window can block
/// its capture forever; it is then shown without one.
const DEADLINE: Duration = Duration::from_secs(4);

#[derive(Debug, Clone, Copy)]
pub struct Target {
    pub source: SourceId,
    /// The source's size, in any unit: only its proportions matter.
    pub size: (u32, u32),
}

impl From<&CaptureSource> for Target {
    fn from(source: &CaptureSource) -> Self {
        Target {
            source: source.source,
            size: (source.width, source.height),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Thumbnail {
    pub id: String,
    /// A `data:image/jpeg;base64,...` URL, or None when it could not be
    /// captured in time (e.g. macOS screen-recording permission missing).
    pub url: Option<String>,
}

/// What a backend reports for each target: its JPEG data URL, or None.
type Found = (SourceId, Option<String>);

/// Captures every target's thumbnail on threads of its own and calls `send`
/// once per target as each is ready, in any order; the ones still missing at
/// the deadline are sent without a picture.
pub fn stream(targets: Vec<Target>, send: impl Fn(Thumbnail) + Send + 'static) {
    let spawned = std::thread::Builder::new()
        .name("screen-capture-thumbnails".into())
        .spawn(move || {
            let deadline = Instant::now() + DEADLINE;
            let (tx, rx) = mpsc::channel();
            capture_all(&targets, &tx);
            drop(tx);
            deliver(&targets, &rx, deadline, send);
        });
    if let Err(e) = spawned {
        log(Level::Error, &format!("spawn thumbnails thread: {e}"));
    }
}

/// Starts every capture; each reports on `tx` when done.
fn capture_all(targets: &[Target], tx: &mpsc::Sender<Found>) {
    #[cfg(windows)]
    windows::capture_all(targets, tx);
    #[cfg(not(windows))]
    {
        #[cfg(target_os = "macos")]
        if macos::available() {
            return macos::capture_all(targets, tx);
        }
        fallback::capture_all(targets, tx);
    }
}

fn deliver(
    targets: &[Target],
    rx: &mpsc::Receiver<Found>,
    deadline: Instant,
    send: impl Fn(Thumbnail),
) {
    let mut pending: Vec<SourceId> = targets.iter().map(|t| t.source).collect();
    while !pending.is_empty() {
        let Some(left) = deadline.checked_duration_since(Instant::now()) else {
            break;
        };
        let Ok((source, url)) = rx.recv_timeout(left) else {
            break; // Out of time, or every capture has reported.
        };
        if let Some(i) = pending.iter().position(|p| *p == source) {
            pending.swap_remove(i);
            send(Thumbnail {
                id: source.to_string(),
                url,
            });
        }
    }
    if !pending.is_empty() {
        log(
            Level::Warning,
            &format!("{} thumbnails missing; shown without them", pending.len()),
        );
    }
    for source in pending {
        send(Thumbnail {
            id: source.to_string(),
            url: None,
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};

    /// Needs a desktop session (and on macOS the screen-recording
    /// permission): `cargo test --lib thumbnails -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn every_source_of_this_machine_gets_a_thumbnail() {
        let started = Instant::now();
        let sources = crate::screen_capture::list_sources::list_sources().unwrap();
        println!(
            "{} sources listed in {:?}",
            sources.len(),
            started.elapsed()
        );
        let got = Arc::new(Mutex::new(Vec::new()));
        let sink = got.clone();
        stream(sources.iter().map(Target::from).collect(), move |t| {
            println!(
                "{:>7.1?} {} {}",
                started.elapsed(),
                t.id,
                t.url.as_ref().map_or(0, |u| u.len())
            );
            sink.lock().unwrap().push(t);
        });
        while got.lock().unwrap().len() < sources.len() && started.elapsed() < DEADLINE * 2 {
            std::thread::sleep(Duration::from_millis(10));
        }
        let got = got.lock().unwrap();
        assert_eq!(got.len(), sources.len());
        let screens = got.iter().filter(|t| t.id.starts_with("monitor:"));
        for screen in screens {
            let url = screen.url.as_deref().expect("screen thumbnail");
            assert!(url.starts_with("data:image/jpeg;base64,"));
        }
    }
}
