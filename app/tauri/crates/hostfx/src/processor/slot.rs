//! One slot on the audio thread: the USB channels it reads and writes, and its chain of effects run in order on
//! them. The slot fades in and out (5 ms), and its bypass crossfades; each effect crossfades its own bypass.

use super::effect::Effect;
use super::level::{peak, store_max, Ramp};
use super::planar::Planar;
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::Arc;

/// The most effects in one slot's chain.
pub const MAX_CHAIN: usize = 8;
/// Room for a whole chain leaving while a whole new one fades in.
pub(super) const CHAIN_CAPACITY: usize = 2 * MAX_CHAIN;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SlotKind {
    /// A bus/FX send comes in, the chain's output goes back to an FX return: bypassed is silent.
    Send,
    /// A channel comes in and its processed signal replaces it: bypassed passes it through dry.
    Insert,
}

/// What the control side and the audio thread share about one slot: atomics only.
pub struct SlotShared {
    pub bypass: AtomicBool,
    /// Highest absolute sample since the control side last read it (f32 bits).
    pub peak_in: AtomicU32,
    pub peak_out: AtomicU32,
}

impl SlotShared {
    pub fn new(bypass: bool) -> Self {
        Self { bypass: AtomicBool::new(bypass), peak_in: AtomicU32::new(0), peak_out: AtomicU32::new(0) }
    }

    /// The peaks since the last call, as linear amplitude.
    pub fn take_peaks(&self) -> (f32, f32) {
        (f32::from_bits(self.peak_in.swap(0, Ordering::Relaxed)), f32::from_bits(self.peak_out.swap(0, Ordering::Relaxed)))
    }
}

pub struct Slot {
    pub(super) key: u64,
    kind: SlotKind,
    shared: Arc<SlotShared>,
    // Boxed so an effect moves in and out of the chain without copying or allocating.
    #[allow(clippy::vec_box)]
    pub(super) chain: Vec<Box<Effect>>,
    /// Device channels, 0-based.
    pub(super) inputs: Box<[usize]>,
    pub(super) outputs: Box<[usize]>,
    channels: usize,
    stride: usize,
    wet: Box<[f32]>,
    presence: Ramp,
    mix: Ramp,
    pub(super) removing: bool,
    /// The chain runs this block (the slot isn't fully bypassed): set by `start`.
    audible: bool,
    /// The chain's first effect had this block in `start`.
    started: Option<u64>,
}

impl Slot {
    /// The channels each effect gets: one per output (at least one per input), so a mono send into a stereo
    /// reverb feeds both of its channels.
    pub fn channels(inputs: usize, outputs: usize) -> usize {
        inputs.max(outputs).max(1)
    }

    /// Builds a slot off the audio thread around a chain built for it (`Effect::new` with its `channels`).
    #[allow(clippy::too_many_arguments, clippy::vec_box)]
    pub fn new(key: u64, kind: SlotKind, shared: Arc<SlotShared>, chain: Vec<Box<Effect>>, inputs: &[usize], outputs: &[usize], sample_rate: f32, max_block: usize) -> Box<Self> {
        assert!(chain.len() <= MAX_CHAIN, "a chain holds at most {MAX_CHAIN} effects");
        let channels = Self::channels(inputs.len(), outputs.len());
        let bypassed = shared.bypass.load(Ordering::Relaxed);
        let mut held = Vec::with_capacity(CHAIN_CAPACITY);
        held.extend(chain);
        Box::new(Self {
            key,
            kind,
            shared,
            chain: held,
            inputs: inputs.into(),
            outputs: outputs.into(),
            channels,
            stride: max_block,
            wet: vec![0.0; channels * max_block].into_boxed_slice(),
            presence: Ramp::new(0.0, sample_rate),
            mix: Ramp::new(if bypassed { 0.0 } else { 1.0 }, sample_rate),
            removing: false,
            audible: false,
            started: None,
        })
    }

    /// Samples of delay the chain adds, as its effects read it when they were built.
    pub fn latency(&self) -> u32 {
        self.chain.iter().filter(|e| !e.leaving).map(|e| e.latency()).sum()
    }

    pub(super) fn faded_out(&self) -> bool {
        self.removing && self.presence.value == 0.0
    }

    /// First pass over the slots: the input goes into the chain's buffer, and a first effect that runs
    /// elsewhere starts on it (see `Plugin::start`), so several slots' plug-ins work at once.
    pub(super) fn start(&mut self, input: &Planar, frames: usize) {
        let stride = self.stride;
        for c in 0..self.channels {
            let wet = &mut self.wet[c * stride..c * stride + frames];
            match self.inputs.get(c).or(self.inputs.last()) {
                Some(&source) => wet.copy_from_slice(input.channel(source, frames)),
                None => wet.fill(0.0),
            }
        }
        if let Some(&first) = self.inputs.first() {
            store_max(&self.shared.peak_in, peak(input.channel(first, frames)));
        }
        self.audible = self.mix.value > 0.0 || !self.shared.bypass.load(Ordering::Relaxed);
        self.started = None;
        if self.audible {
            if let Some(first) = self.chain.iter_mut().find(|e| e.audible()) {
                first.start(&mut self.wet, stride, frames, self.channels);
                self.started = Some(first.key);
            }
        }
    }

    /// Runs the chain and mixes its output into `output`. Effects that finished leaving come back through
    /// `retire`.
    pub(super) fn process(&mut self, input: &Planar, output: &mut Planar, frames: usize, retire: &mut impl FnMut(Box<Effect>)) {
        let (g0, g1) = self.presence.advance(if self.removing { 0.0 } else { 1.0 }, frames);
        let (m0, m1) = self.mix.advance(if self.shared.bypass.load(Ordering::Relaxed) { 0.0 } else { 1.0 }, frames);
        let stride = self.stride;

        if self.audible {
            for effect in self.chain.iter_mut() {
                let started = self.started == Some(effect.key);
                effect.process(&mut self.wet, stride, frames, self.channels, started);
            }
        }
        let mut i = 0;
        while i < self.chain.len() {
            if self.chain[i].faded_out() {
                retire(self.chain.remove(i));
            } else {
                i += 1;
            }
        }

        let steady = g0 == 1.0 && g1 == 1.0 && m0 == 1.0 && m1 == 1.0;
        let mut out_peak = 0.0f32;
        for (j, &destination) in self.outputs.iter().enumerate() {
            let c = j.min(self.channels - 1);
            let wet = &self.wet[c * stride..c * stride + frames];
            out_peak = out_peak.max(peak(wet));
            if steady {
                for (o, w) in output.channel_mut(destination, frames).iter_mut().zip(wet) {
                    *o += w;
                }
                continue;
            }
            let dry_source = match self.kind {
                SlotKind::Insert => self.inputs.get(j).or(self.inputs.last()).copied(),
                SlotKind::Send => None,
            };
            let inv = 1.0 / frames as f32;
            #[allow(clippy::needless_range_loop)]
            for i in 0..frames {
                let t = i as f32 * inv;
                let g = g0 + (g1 - g0) * t;
                let m = m0 + (m1 - m0) * t;
                let dry = dry_source.map_or(0.0, |s| input.channel(s, frames)[i]);
                output.channel_mut(destination, frames)[i] += g * (m * wet[i] + (1.0 - m) * dry);
            }
        }
        store_max(&self.shared.peak_out, out_peak * g1.max(g0));
    }
}
