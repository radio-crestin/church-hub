//! `fx.ping`: a slot's round trip through the console, measured by a burst on its USB return that the console
//! loops back to its USB send (the server sets up that loop, and undoes it, around the ping).

use super::Engine;
use crate::ping;
use crate::processor::{Command, PingJob};
use serde::Serialize;
use std::time::{Duration, Instant};

const CAPTURE_SECONDS: f32 = 0.5;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PingResult {
    /// From sending the burst to hearing it back, through the console and both USB directions.
    pub samples: u32,
    pub ms: f32,
    pub sample_rate: u32,
    pub buffer_frames: u32,
    /// How sure the match is, 0-1.
    pub confidence: f32,
    /// The burst came back upside down.
    pub inverted: bool,
    /// The chain's own latency (lookahead), in samples.
    pub chain_latency: u32,
    /// What the slot delays its signal by in all: the loop plus the chain.
    pub total_ms: f32,
}

impl Engine {
    /// Measures the slot's round trip: a burst on a USB output, listened for on a USB input, the slot's first
    /// ones unless `channels` (input, output, 1-based) says where the console's ping loop runs. Waits for it
    /// (half a second, two at most).
    pub fn ping(&mut self, slot: &str, channels: Option<(u16, u16)>) -> Result<PingResult, String> {
        self.collect();
        let i = self.slot_index(slot)?;
        let entry = &self.slots[i];
        let (input, output) = match channels.or(entry.config.inputs.first().zip(entry.config.outputs.first()).map(|(&i, &o)| (i, o))) {
            Some((i, o)) if i > 0 && o > 0 => (i as usize - 1, o as usize - 1),
            _ => return Err("The slot needs a USB input and output to measure".into()),
        };
        let chain_latency: u32 = entry.effects.iter().filter(|e| !e.config.bypass).map(|e| e.hosted.as_ref().map_or(e.latency, |h| h.latency())).sum();
        let attached = self.attached.as_mut().ok_or("The engine isn't running")?;
        if input >= attached.in_channels || output >= attached.out_channels {
            return Err(format!("The device has {} USB inputs and {} outputs", attached.in_channels, attached.out_channels));
        }
        let rate = attached.sample_rate;
        let signal = ping::burst(ping::BURST_LEVEL);
        self.returned_pings.clear();
        let capture = vec![0.0; (rate as f32 * CAPTURE_SECONDS) as usize].into_boxed_slice();
        attached.handle.send(Command::Ping(Box::new(PingJob { output: Some(output), inputs: Box::new([input]), signal: signal.clone(), capture, position: 0, silence_others: true })))?;
        let buffer_frames = attached.buffer_frames;

        let deadline = Instant::now() + Duration::from_secs_f32(CAPTURE_SECONDS + 1.5);
        let job = loop {
            std::thread::sleep(Duration::from_millis(20));
            self.collect();
            if let Some(job) = self.returned_pings.pop() {
                break job;
            }
            if Instant::now() > deadline || self.attached.is_none() {
                return Err("The measurement didn't finish (the engine stopped or stalled)".into());
            }
        };
        let echo = ping::find_echo(&signal, &job.capture)
            .ok_or("The ping didn't come back: loop the slot's USB return back to its USB send on the console and try again")?;
        let ms = |samples: f32| samples * 1000.0 / rate as f32;
        Ok(PingResult {
            samples: echo.delay as u32,
            ms: ms(echo.delay as f32),
            sample_rate: rate,
            buffer_frames,
            confidence: echo.confidence,
            inverted: echo.inverted,
            chain_latency,
            total_ms: ms(echo.delay as f32 + chain_latency as f32),
        })
    }
}
