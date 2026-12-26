//! The feed as the request loop holds it: its status, and ending it, while the output thread writes to it.

use super::feed_shared::FeedShared;
use super::wav::line::Line;
use super::{srt, wav};
use std::process::Child;
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};

pub enum Control {
    Wav(Arc<FeedShared>, Arc<Line>),
    Srt(Arc<FeedShared>, Arc<Mutex<Option<Child>>>),
}

impl Control {
    pub fn shared(&self) -> &FeedShared {
        match self {
            Control::Wav(shared, _) | Control::Srt(shared, _) => shared,
        }
    }

    /// The card's clock against this computer's; only the feed to OBS keeps to the computer's.
    pub fn card_ppm(&self) -> Option<f64> {
        match self {
            Control::Wav(_, line) => Some(line.card_ppm()),
            Control::Srt(..) => None,
        }
    }

    pub fn card_ahead_ms(&self) -> Option<f64> {
        match self {
            Control::Wav(_, line) => Some(line.card_ahead_ms()),
            Control::Srt(..) => None,
        }
    }

    pub fn stop(&self) {
        match self {
            Control::Wav(shared, _) => wav::stop(shared),
            Control::Srt(shared, child) => {
                shared.stop.store(true, Ordering::Relaxed);
                srt::kill(child);
            }
        }
    }

    /// Lets who reads it go once; they may join again.
    pub fn drop_callers(&self) {
        match self {
            Control::Wav(shared, _) => {
                shared.drops.fetch_add(1, Ordering::Relaxed);
            }
            Control::Srt(_, child) => srt::kill(child),
        }
    }
}
