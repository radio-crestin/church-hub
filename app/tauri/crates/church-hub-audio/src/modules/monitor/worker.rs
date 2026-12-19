//! A monitor's worker thread (never the audio thread): reads its input every 10 ms, resamples it to 48 kHz when
//! the source runs at another rate, and sends it as 10 ms Opus packets.

use super::encoder::SAMPLE_RATE;
use super::input::Input;
use super::input_recording;
use super::packetizer::Packetizer;
use super::resampler::Resampler;
use crate::out::Out;
use base64::Engine as _;
use serde_json::json;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

/// The worker reads its input this often, one packet's worth; a source holds a second, so a slow wake never drops.
const READ_EVERY: Duration = Duration::from_millis(10);

pub struct Worker {
    pub id: u64,
    pub input: Input,
    pub width: usize,
    /// The input's sample rate.
    pub rate: u32,
    pub packets: Packetizer,
    pub stop: Arc<AtomicBool>,
    pub out: Out,
}

impl Worker {
    pub fn run(mut self) {
        let (id, out) = (self.id, self.out.clone());
        // A panic in the encoder must still end the stream: listeners hear why, and the server stops it.
        let worked = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| self.serve()));
        match worked {
            Ok(true) => {}
            Ok(false) => out.event(
                "monitor.ended",
                json!({ "id": id, "reason": "sourceStopped" }),
            ),
            Err(_) => {
                log::error!("monitor {id}: its encoder panicked");
                out.event(
                    "monitor.ended",
                    json!({ "id": id, "reason": "encoderFailed" }),
                );
            }
        }
    }

    /// Sends packets until stopped (true) or its source ends (false).
    fn serve(&mut self) -> bool {
        let (id, width) = (self.id, self.width);
        let mut record = input_recording(
            std::env::var_os("CHURCH_HUB_MONITOR_RECORD").map(PathBuf::from),
            id,
            width,
        );
        let mut read = Vec::with_capacity(self.rate.max(SAMPLE_RATE) as usize * width);
        let mut resampled = Vec::with_capacity(SAMPLE_RATE as usize * width);
        let mut resampler =
            (self.rate != SAMPLE_RATE).then(|| Resampler::new(width, self.rate, SAMPLE_RATE));
        let base64 = base64::engine::general_purpose::STANDARD;
        let mut stopped = true;
        while !self.stop.load(Ordering::Relaxed) {
            if self.input.ended() {
                stopped = false;
                break;
            }
            std::thread::sleep(READ_EVERY);
            read.clear();
            self.input.read_into(&mut read);
            let buffer = match resampler.as_mut() {
                Some(r) => {
                    resampled.clear();
                    r.push(&read, &mut resampled);
                    &resampled
                }
                None => &read,
            };
            if let Some(wav) = record.as_mut() {
                if let Err(e) = wav.write(buffer) {
                    log::warn!("monitor {id}: recording stopped: {e}");
                    record = None;
                }
            }
            let out = &self.out;
            self.packets.push(buffer, |packet| {
                out.event(
                    "monitor.packet",
                    json!({ "id": id, "data": base64.encode(packet) }),
                );
            });
        }
        if let Some(Err(e)) = record.map(audio_io::WavWriter::finish) {
            log::warn!("monitor {id}: recording not finished: {e}");
        }
        stopped
    }
}
