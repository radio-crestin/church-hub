//! Content detection (`detect.enabled` only): hears speech, a song or a prayer from the role microphones and sets
//! the mix's mode, which can choose the profile. It hears those microphones' inputs from the mix thread
//! (`run::listen`), on whichever card they are, before trim and fader: their level against their own quiet level is
//! what counts. It runs on a thread of its own, and hands the quiet levels it learned to the next detector, so a new
//! setup decides at once.

mod detect_thread;
pub mod detector;
mod floor;
mod room_ear;

use super::config::BroadcastConfig;
use super::model::Model;
use super::run::commands::Command;
use super::run::listen::Listen;
use detector::{DetectStatus, Detector, Listened};
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex};

pub type QuietLevels = Arc<Mutex<BTreeMap<String, f32>>>;

pub struct Detection {
    stop: Arc<AtomicBool>,
    commands: Sender<Command>,
    pub status: Arc<Mutex<DetectStatus>>,
}

impl Detection {
    /// Starts listening when the setup asks for it and names at least one role channel.
    pub fn start(
        commands: Sender<Command>,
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
        let mut inputs: Vec<(u8, u16)> = Vec::new();
        let mut listened = Vec::new();
        for name in names {
            let Some(channel) = config.channels.iter().find(|c| &c.name == name) else {
                continue;
            };
            let input = (channel.card, channel.source);
            let column = inputs.iter().position(|i| *i == input).unwrap_or_else(|| {
                inputs.push(input);
                inputs.len() - 1
            });
            listened.push(Listened {
                name: name.clone(),
                column,
                may_be_gone: channel.card != 0,
            });
        }
        if listened.is_empty() {
            return Ok(None);
        }
        let width = inputs.len();
        let mut detector = Detector::new(d, listened, rate as f32);
        detector.remember(&quiet.lock().expect("quiet levels"));
        let status = Arc::new(Mutex::new(detector.status.clone()));
        let (listen, reader) = Listen::new(inputs, rate as usize);
        let stop = Arc::new(AtomicBool::new(false));
        detect_thread::spawn(detect_thread::DetectThread {
            detector,
            reader,
            width,
            stop: stop.clone(),
            status: status.clone(),
            quiet,
            model,
        })?;
        let _ = commands.send(Command::Listen(Some(listen)));
        Ok(Some(Detection {
            stop,
            commands,
            status,
        }))
    }

    pub fn stop(&self) {
        self.stop.store(true, Ordering::Relaxed);
        let _ = self.commands.send(Command::Listen(None));
    }
}

#[cfg(test)]
mod tests;
