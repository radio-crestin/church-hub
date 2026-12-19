//! The detector's thread: reads the role microphones' tap every 20 ms, and on a new mode sets it on the model,
//! which may change the profile.

use super::detector::{DetectStatus, Detector};
use super::QuietLevels;
use crate::modules::broadcast::config::Mode;
use crate::modules::broadcast::model::Model;
use audio_io::TapReader;
use serde_json::json;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

pub struct DetectThread {
    pub detector: Detector,
    pub reader: TapReader,
    pub width: usize,
    pub stop: Arc<AtomicBool>,
    pub status: Arc<Mutex<DetectStatus>>,
    pub quiet: QuietLevels,
    pub model: Arc<Mutex<Model>>,
}

pub fn spawn(thread: DetectThread) -> Result<(), String> {
    std::thread::Builder::new()
        .name("broadcast detect".into())
        .spawn(move || run(thread))
        .map(|_| ())
        .map_err(|e| e.to_string())
}

fn run(mut t: DetectThread) {
    let mut pending: Vec<f32> = Vec::with_capacity(t.width * 48_000);
    while !t.stop.load(Ordering::Relaxed) {
        std::thread::sleep(Duration::from_millis(20));
        t.reader.read_into(&mut pending);
        let whole = pending.len() / t.width * t.width;
        let heard = t.detector.push(&pending[..whole], t.width);
        pending.drain(..whole);
        let status = t.detector.status.clone();
        let fresh = *t.status.lock().expect("detect status") != status;
        if fresh {
            *t.status.lock().expect("detect status") = status;
            *t.quiet.lock().expect("quiet levels") = t.detector.quiet_levels();
        }
        if let Some(mode) = heard {
            set_mode(&t.model, mode);
        }
    }
}

fn set_mode(model: &Mutex<Model>, mode: Mode) {
    let mut m = model.lock().expect("model lock");
    m.mode = mode;
    m.mode_since = Instant::now();
    m.event(
        "content",
        format!("Heard: {}", format!("{mode:?}").to_lowercase()),
    );
    m.out.event(
        "broadcast.state",
        json!({ "content": { "mode": mode, "sinceMs": 0 } }),
    );
    m.resolve_profile(false);
}
