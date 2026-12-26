//! What the output's feed is doing, shared by its threads and the status: its port, whether a caller reads it, and
//! where in time what the caller plays began.

use super::super::model::now_ms;
use crate::out::Out;
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FeedState {
    Starting,
    Listening,
    Connected,
    Down,
}

impl FeedState {
    fn word(self) -> &'static str {
        match self {
            FeedState::Starting => "starting",
            FeedState::Listening => "listening",
            FeedState::Connected => "connected",
            FeedState::Down => "down",
        }
    }
}

pub struct FeedShared {
    pub port: u16,
    state: Mutex<(FeedState, Option<String>)>,
    pub restarts: AtomicU64,
    pub dropped_blocks: AtomicU64,
    pub stop: AtomicBool,
    /// Each drop (`drop_callers`) counts it up: a caller joined before it is let go.
    pub drops: AtomicU64,
    /// When the first sound the last caller got reached the feed, in epoch ms: what it plays is this old, plus its
    /// own wait before it started playing.
    first_sound_at_ms: Mutex<Option<f64>>,
    out: Out,
}

impl FeedShared {
    pub fn new(port: u16, out: Out) -> Self {
        Self {
            port,
            state: Mutex::new((FeedState::Starting, None)),
            restarts: AtomicU64::new(0),
            dropped_blocks: AtomicU64::new(0),
            stop: AtomicBool::new(false),
            drops: AtomicU64::new(0),
            first_sound_at_ms: Mutex::new(None),
            out,
        }
    }

    pub fn status(&self) -> Value {
        let (state, error) = self.state.lock().expect("feed state").clone();
        json!({
            "port": self.port,
            "state": state.word(),
            "restarts": self.restarts.load(Ordering::Relaxed),
            "droppedMs": self.dropped_blocks.load(Ordering::Relaxed) * 10,
            "firstSoundAtMs": *self.first_sound_at_ms.lock().expect("first sound"),
            "error": error,
        })
    }

    pub fn is_connected(&self) -> bool {
        self.state.lock().expect("feed state").0 == FeedState::Connected
    }

    pub fn stopped(&self) -> bool {
        self.stop.load(Ordering::Relaxed)
    }

    /// A caller joined, and the first sound it gets reached the feed at `first_sound_at_ms`.
    pub fn joined(&self, first_sound_at_ms: f64) {
        *self.first_sound_at_ms.lock().expect("first sound") = Some(first_sound_at_ms);
        self.set(FeedState::Connected, None);
    }

    pub fn set(&self, state: FeedState, error: Option<String>) {
        let mut now = self.state.lock().expect("feed state");
        // A caller that joins again tells its new first sound, so it is news too.
        if now.0 == state && state != FeedState::Connected {
            return;
        }
        let same = now.0 == state;
        *now = (state, error);
        drop(now);
        self.out
            .event("broadcast.state", json!({ "feed": self.status() }));
        if same {
            return;
        }
        self.out.event(
            "broadcast.event",
            json!({ "at": now_ms(), "kind": "output", "message": format!("Feed: {}", state.word()) }),
        );
    }
}
