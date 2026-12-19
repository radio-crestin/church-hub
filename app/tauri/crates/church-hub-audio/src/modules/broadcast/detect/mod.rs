//! Content detection (`detect.enabled` only): hears speech, a song or a prayer from the role microphones and sets
//! the mix's mode, which can choose the profile. It reads those microphones from a tap of its own on the card
//! (their level against their own quiet level, so trim and faders don't matter), on a thread of its own, and
//! hands the quiet levels it learned to the next detector, so a new setup decides at once.

mod detect_thread;
pub mod detector;
mod floor;
mod room_ear;

use super::config::BroadcastConfig;
use super::model::Model;
use crate::registry::Ctx;
use audio_io::{NodeId, StreamOptions, Tap, TapSource};
use detector::{DetectStatus, Detector, Listened};
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

pub type QuietLevels = Arc<Mutex<BTreeMap<String, f32>>>;

pub struct Detection {
    stop: Arc<AtomicBool>,
    device: String,
    tap: NodeId,
    pub status: Arc<Mutex<DetectStatus>>,
}

impl Detection {
    /// Starts listening when the setup asks for it and names at least one role channel.
    pub fn start(
        ctx: &mut Ctx,
        device: &str,
        rate: u32,
        config: &BroadcastConfig,
        quiet: QuietLevels,
        model: Arc<Mutex<Model>>,
    ) -> Result<Option<Detection>, String> {
        let d = &config.detect;
        if !d.enabled {
            return Ok(None);
        }
        let roles = d.speech.iter().chain(&d.team).chain(&d.room);
        let mut names: Vec<&String> = Vec::new();
        roles.for_each(|n| {
            if !names.contains(&n) {
                names.push(n);
            }
        });
        let mut sources: Vec<usize> = Vec::new();
        let mut listened = Vec::new();
        for name in names {
            let Some(channel) = config.channels.iter().find(|c| &c.name == name) else {
                continue;
            };
            let input = usize::from(channel.source) - 1;
            let column = sources.iter().position(|s| *s == input).unwrap_or_else(|| {
                sources.push(input);
                sources.len() - 1
            });
            listened.push(Listened {
                name: name.clone(),
                column,
            });
        }
        if listened.is_empty() {
            return Ok(None);
        }
        let width = sources.len();
        let mut detector = Detector::new(d, listened, rate as f32);
        detector.remember(&quiet.lock().expect("quiet levels"));
        let status = Arc::new(Mutex::new(detector.status.clone()));
        let (tap, reader) = Tap::new(sources, TapSource::Input, rate as usize);
        let options = StreamOptions {
            input: true,
            output: false,
            ..Default::default()
        };
        let node = ctx.engine.add_node(device, &options, Box::new(tap))?;
        let stop = Arc::new(AtomicBool::new(false));
        let spawned = detect_thread::spawn(detect_thread::DetectThread {
            detector,
            reader,
            width,
            stop: stop.clone(),
            status: status.clone(),
            quiet,
            model,
        });
        if let Err(e) = spawned {
            let _ = ctx.engine.remove_node(device, node);
            return Err(e);
        }
        Ok(Some(Detection {
            stop,
            device: device.to_string(),
            tap: node,
            status,
        }))
    }

    pub fn stop(&self, ctx: &mut Ctx) {
        self.stop.store(true, Ordering::Relaxed);
        let _ = ctx.engine.remove_node(&self.device, self.tap);
    }
}

#[cfg(test)]
mod tests;
