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

/// Gets a ping's result, on the thread that analysed it.
pub type PingDone = Box<dyn FnOnce(Result<PingResult, String>) + Send>;

/// A ping on the audio thread: what its result needs once the capture comes back.
pub(super) struct PendingPing {
    signal: Box<[f32]>,
    sample_rate: u32,
    buffer_frames: u32,
    chain_latency: u32,
    deadline: Instant,
    done: PingDone,
}

impl PendingPing {
    fn measure(&self, capture: &[f32]) -> Result<PingResult, String> {
        let echo = ping::find_echo(&self.signal, capture)
            .ok_or("The ping didn't come back: loop the slot's USB return back to its USB send on the console and try again")?;
        let ms = |samples: f32| samples * 1000.0 / self.sample_rate as f32;
        Ok(PingResult {
            samples: echo.delay as u32,
            ms: ms(echo.delay as f32),
            sample_rate: self.sample_rate,
            buffer_frames: self.buffer_frames,
            confidence: echo.confidence,
            inverted: echo.inverted,
            chain_latency: self.chain_latency,
            total_ms: ms(echo.delay as f32 + self.chain_latency as f32),
        })
    }
}

impl Engine {
    /// Measures the slot's round trip: a burst on a USB output, listened for on a USB input, the slot's first
    /// ones unless `channels` (input, output, 1-based) says where the console's ping loop runs. Returns at once;
    /// `done` gets the result once the capture (half a second) comes back on a tick or a request, or why it
    /// failed: at once when it can't start, later when the engine stops or nothing comes back within two seconds.
    pub fn ping(&mut self, slot: &str, channels: Option<(u16, u16)>, done: PingDone) {
        self.collect();
        match self.start_ping(slot, channels) {
            Ok(started) => self.pending_ping = Some(PendingPing { done, ..started }),
            Err(error) => done(Err(error)),
        }
    }

    /// Sends the burst; what the result needs comes back (with a `done` that does nothing, for `ping`'s own).
    fn start_ping(&mut self, slot: &str, channels: Option<(u16, u16)>) -> Result<PendingPing, String> {
        if self.pending_ping.is_some() {
            return Err("A measurement is already running".into());
        }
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
        let signal = ping::burst(ping::BURST_LEVEL);
        let capture = vec![0.0; (attached.sample_rate as f32 * CAPTURE_SECONDS) as usize].into_boxed_slice();
        attached.handle.send(Command::Ping(Box::new(PingJob { output: Some(output), inputs: Box::new([input]), signal: signal.clone(), capture, position: 0, silence_others: true })))?;
        Ok(PendingPing {
            signal,
            sample_rate: attached.sample_rate,
            buffer_frames: attached.buffer_frames,
            chain_latency,
            deadline: Instant::now() + Duration::from_secs_f32(CAPTURE_SECONDS + 1.5),
            done: Box::new(|_| {}),
        })
    }

    /// The capture came back: it is analysed (a few milliseconds of correlation) and answered on its own thread.
    pub(super) fn ping_returned(&mut self, job: Box<PingJob>) {
        let Some(pending) = self.pending_ping.take() else { return };
        let analysis = std::thread::Builder::new().name("hostfx-ping".into()).spawn(move || {
            let result = pending.measure(&job.capture);
            (pending.done)(result);
        });
        // The closure dropped with its `done`: the caller hears that it ended unanswered.
        if let Err(error) = analysis {
            eprintln!("hostfx: the ping's analysis didn't start: {error}");
        }
    }

    /// Fails the ping in flight: the engine stopped (`always`), or it is past its deadline.
    pub(super) fn ping_stalled(&mut self, always: bool) {
        if self.pending_ping.as_ref().is_some_and(|p| always || Instant::now() > p.deadline) {
            let pending = self.pending_ping.take().expect("checked above");
            (pending.done)(Err("The measurement didn't finish (the engine stopped or stalled)".into()));
        }
    }
}
