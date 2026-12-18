//! The audio thread's side of a hosted plugin: hands each block to the plugin host process through
//! the shared audio block and waits for it until a deadline. A plugin that is late, loading or
//! crashed costs the slot that block (dry for an insert, silent for a send), never the engine.

use super::instance::{Instance, Shared};
use super::HOSTED_INFO;
use crate::plugin::{AudioBlock, Params, Plugin, PluginInfo};
use crate::processor::SlotKind;
use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::{Duration, Instant};

/// The share of a block's time the engine waits for a hosted plugin: the rest is for everything else.
pub const DEADLINE_SHARE: f64 = 0.5;

pub struct Proxy {
    // Holds the plugin host process for as long as the slot may still be on the audio thread.
    instance: Arc<Instance>,
    shared: Arc<Shared>,
    kind: SlotKind,
    sample_rate: f64,
    /// The block handed over in `start`, waited for in `process`.
    sent: Option<u32>,
    own_time: Option<Duration>,
}

impl Proxy {
    pub fn new(instance: Arc<Instance>, kind: SlotKind) -> Self {
        let shared = instance.shared().clone();
        Self { instance, shared, kind, sample_rate: 48_000.0, sent: None, own_time: None }
    }

    fn fail(&self, audio: &mut AudioBlock) {
        play_without_plugin(self.kind, audio);
    }
}

/// What a slot plays when its plugin can't: an insert its input (already in the block), a send
/// nothing.
fn play_without_plugin(kind: SlotKind, audio: &mut AudioBlock) {
    if kind == SlotKind::Send {
        for channel in audio.channels_mut() {
            channel.fill(0.0);
        }
    }
}

/// The audio thread's side of a slot whose installed plugin the scan hasn't found: it plays as if
/// the plugin couldn't, until a scan finds it.
pub struct NotInstalled(pub SlotKind);

impl Plugin for NotInstalled {
    fn info(&self) -> &'static PluginInfo {
        &HOSTED_INFO
    }

    fn prepare(&mut self, _sample_rate: f32, _max_block: usize, _channels: usize) {}

    fn process(&mut self, audio: &mut AudioBlock, _params: &Params) {
        play_without_plugin(self.0, audio);
    }
}

impl Plugin for Proxy {
    fn info(&self) -> &'static PluginInfo {
        &HOSTED_INFO
    }

    fn prepare(&mut self, sample_rate: f32, max_block: usize, _channels: usize) {
        self.sample_rate = sample_rate as f64;
        self.instance.prepare(sample_rate as f64, max_block as u32);
    }

    fn latency(&self) -> u32 {
        self.instance.latency()
    }

    fn start(&mut self, audio: &AudioBlock) {
        self.sent = None;
        let header = self.shared.shm.header();
        // A block it hasn't finished yet holds the shared buffers: skip until it catches up.
        if !self.shared.ready() || header.done.load(Ordering::Acquire) != header.request.load(Ordering::Relaxed) {
            return;
        }
        let frames = audio.frames();
        let channels = self.shared.shm.channels();
        for c in 0..channels {
            // Safe: the host only reads the input after `request` moves on.
            let input = unsafe { &mut self.shared.shm.input(c)[..frames] };
            input.copy_from_slice(audio.channel(c.min(audio.channels().saturating_sub(1))));
        }
        header.frames.store(frames as u32, Ordering::Relaxed);
        let seq = header.request.load(Ordering::Relaxed).wrapping_add(1);
        header.request.store(seq, Ordering::Release);
        self.shared.bell.ring();
        self.sent = Some(seq);
    }

    fn process(&mut self, audio: &mut AudioBlock, _params: &Params) {
        self.own_time = None;
        self.shared.blocks.fetch_add(1, Ordering::Relaxed);
        let Some(seq) = self.sent.take() else {
            if self.shared.alive.load(Ordering::Relaxed) {
                self.shared.late_blocks.fetch_add(1, Ordering::Relaxed);
            }
            return self.fail(audio);
        };
        let header = self.shared.shm.header();
        let frames = audio.frames();
        let deadline = Instant::now() + Duration::from_secs_f64(frames as f64 / self.sample_rate * DEADLINE_SHARE);
        let mut spins = 0u32;
        while header.done.load(Ordering::Acquire) != seq {
            std::hint::spin_loop();
            spins = spins.wrapping_add(1);
            if spins.is_multiple_of(64) && Instant::now() >= deadline {
                self.shared.late_blocks.fetch_add(1, Ordering::Relaxed);
                return self.fail(audio);
            }
        }
        let channels = self.shared.shm.channels().min(audio.channels());
        for c in 0..channels {
            // Safe: the host finished this block (`done == seq`) and waits for the next request.
            let output = unsafe { &self.shared.shm.output(c)[..frames] };
            audio.channel_mut(c).copy_from_slice(output);
        }
        let nanos = header.process_ns.load(Ordering::Relaxed);
        self.own_time = Some(Duration::from_nanos(nanos as u64));
        self.shared.record_cpu(nanos as f32 * 1e-9 * self.sample_rate as f32 / frames.max(1) as f32 * 100.0);
    }

    fn own_time(&self) -> Option<Duration> {
        self.own_time
    }
}
