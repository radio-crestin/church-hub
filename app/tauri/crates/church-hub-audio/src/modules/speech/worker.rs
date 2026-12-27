//! The session's own thread (never the audio thread): every 10 ms it sends on what was heard and plays what was said.

use super::ear::Ear;
use super::voice::Voice;
use crate::out::Out;
use base64::Engine as _;
use serde_json::json;
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::time::Duration;

const TURN: Duration = Duration::from_millis(10);

pub struct Worker {
    pub ear: Ear,
    pub voice: Option<Voice>,
    pub said: Receiver<Vec<i16>>,
    pub out: Out,
}

impl Worker {
    /// Runs until the session lets go of its end of `said`.
    pub fn run(mut self) {
        loop {
            let said = match self.said.recv_timeout(TURN) {
                Ok(said) => Some(said),
                Err(RecvTimeoutError::Timeout) => None,
                Err(RecvTimeoutError::Disconnected) => return,
            };
            if let Some(voice) = &mut self.voice {
                if let Some(said) = said {
                    voice.say(&said);
                }
                voice.play();
            }
            while let Some(piece) = self.ear.piece() {
                let data = base64::engine::general_purpose::STANDARD.encode(piece);
                self.out.event("speech.heard", json!({ "data": data }));
            }
        }
    }
}
