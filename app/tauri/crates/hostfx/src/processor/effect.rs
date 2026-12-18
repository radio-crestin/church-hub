//! One effect in a slot's chain, on the audio thread: its plug-in, and the bypass crossfade that takes it in
//! and out of the signal without a click. An effect added to a running chain fades in from bypassed; one taken
//! out fades to bypassed first (`leaving`) and then goes back to be freed. An effect whose output goes NaN or
//! infinite is silenced for those samples and reset, and the control side hears of it (`EffectShared::faults`).

use super::level::{sanitize, store_max, Ramp};
use crate::plugin::{AudioBlock, Params, Plugin};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Instant;

/// What the control side and the audio thread share about one effect: atomics only.
pub struct EffectShared {
    pub params: Params,
    pub bypass: AtomicBool,
    /// The effect's share of each buffer's time, in percent (f32 bits): smoothed, and the worst
    /// since the control side last read it.
    pub cpu: AtomicU32,
    pub cpu_peak: AtomicU32,
    /// Blocks whose output had NaN or infinite samples (silenced, the effect reset) since the control side last read it.
    pub faults: AtomicU64,
}

impl EffectShared {
    pub fn new(params: Params, bypass: bool) -> Self {
        Self { params, bypass: AtomicBool::new(bypass), cpu: AtomicU32::new(0), cpu_peak: AtomicU32::new(0), faults: AtomicU64::new(0) }
    }

    /// Blocks the effect's output went NaN or infinite since the last call.
    pub fn take_faults(&self) -> u64 {
        self.faults.swap(0, Ordering::Relaxed)
    }

    /// The effect's CPU in percent of the buffer time: smoothed, and the worst since the last call.
    pub fn take_cpu(&self) -> (f32, f32) {
        (f32::from_bits(self.cpu.load(Ordering::Relaxed)), f32::from_bits(self.cpu_peak.swap(0, Ordering::Relaxed)))
    }

    fn record_cpu(&self, percent: f32) {
        let average = f32::from_bits(self.cpu.load(Ordering::Relaxed));
        self.cpu.store((average + 0.02 * (percent - average)).to_bits(), Ordering::Relaxed);
        store_max(&self.cpu_peak, percent);
    }
}

pub struct Effect {
    pub(super) key: u64,
    shared: Arc<EffectShared>,
    plugin: Box<dyn Plugin>,
    /// The effect's input kept for the crossfade, `channels` runs of `stride`.
    dry: Box<[f32]>,
    mix: Ramp,
    /// Taken out of the chain: fades to bypassed, then goes back to be freed.
    pub(super) leaving: bool,
    /// Where it was in the chain when it began leaving.
    pub(super) index: usize,
    sample_rate: f32,
}

impl Effect {
    /// Builds and prepares an effect off the audio thread. `fade_in`: it joins a chain already playing, so it
    /// crossfades in from bypassed.
    pub fn new(key: u64, mut plugin: Box<dyn Plugin>, shared: Arc<EffectShared>, channels: usize, sample_rate: f32, max_block: usize, fade_in: bool) -> Box<Self> {
        plugin.prepare(sample_rate, max_block, channels);
        let on = !fade_in && !shared.bypass.load(Ordering::Relaxed);
        Box::new(Self {
            key,
            shared,
            plugin,
            dry: vec![0.0; channels * max_block].into_boxed_slice(),
            mix: Ramp::new(if on { 1.0 } else { 0.0 }, sample_rate),
            leaving: false,
            index: 0,
            sample_rate,
        })
    }

    pub fn latency(&self) -> u32 {
        self.plugin.latency()
    }

    /// It plays this block (not fully bypassed).
    pub(super) fn audible(&self) -> bool {
        self.mix.value > 0.0 || self.target() > 0.0
    }

    pub(super) fn faded_out(&self) -> bool {
        self.leaving && self.mix.value == 0.0
    }

    fn target(&self) -> f32 {
        if self.leaving || self.shared.bypass.load(Ordering::Relaxed) {
            0.0
        } else {
            1.0
        }
    }

    /// Hands the block to an effect that runs elsewhere (an installed plug-in in its own process), so it can
    /// start before `process` waits for it. Audio thread rules apply.
    pub(super) fn start(&mut self, wet: &mut [f32], stride: usize, frames: usize, channels: usize) {
        self.plugin.start(&AudioBlock::new(wet, stride, frames, channels));
    }

    /// Runs the effect in place on `wet`, crossfading with its input while it is switched in or out. `started`:
    /// `start` already had this block.
    pub(super) fn process(&mut self, wet: &mut [f32], stride: usize, frames: usize, channels: usize, started: bool) {
        if !self.audible() {
            self.shared.record_cpu(0.0);
            return;
        }
        let (m0, m1) = self.mix.advance(self.target(), frames);
        let steady = m0 == 1.0 && m1 == 1.0;
        if !steady {
            for c in 0..channels {
                self.dry[c * stride..c * stride + frames].copy_from_slice(&wet[c * stride..c * stride + frames]);
            }
        }
        if !started {
            self.start(wet, stride, frames, channels);
        }
        let begun = Instant::now();
        self.plugin.process(&mut AudioBlock::new(wet, stride, frames, channels), &self.shared.params);
        let seconds = self.plugin.own_time().unwrap_or_else(|| begun.elapsed()).as_secs_f32();
        self.shared.record_cpu(seconds * self.sample_rate / frames.max(1) as f32 * 100.0);
        // A NaN or infinity would reach the console through every effect after it: silence it here and start the
        // effect over (its filters' state is what keeps feeding it back).
        let mut broken = false;
        for c in 0..channels {
            broken |= sanitize(&mut wet[c * stride..c * stride + frames]);
        }
        if broken {
            self.plugin.reset();
            self.shared.faults.fetch_add(1, Ordering::Relaxed);
        }
        if steady {
            return;
        }
        let inv = 1.0 / frames as f32;
        for c in 0..channels {
            let dry = &self.dry[c * stride..c * stride + frames];
            for (i, (w, d)) in wet[c * stride..c * stride + frames].iter_mut().zip(dry).enumerate() {
                let m = m0 + (m1 - m0) * i as f32 * inv;
                *w = m * *w + (1.0 - m) * d;
            }
        }
    }
}
