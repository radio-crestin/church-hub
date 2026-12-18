//! What a host effect implements (Host FX), and the effects built in.
//!
//! A plugin runs on the audio thread: `process` must not allocate, lock or make system calls.
//! Everything that may (allocating delay lines, loading state) happens in `prepare` and
//! `set_state`, which the engine calls before the plugin reaches the audio thread.

use serde::Serialize;
use serde_json::Value;
use std::sync::atomic::{AtomicU32, Ordering};

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ParamInfo {
    pub id: &'static str,
    pub name: &'static str,
    pub min: f32,
    pub max: f32,
    pub default: f32,
    /// "dB", "ms", "%", "Hz", "" …
    pub unit: &'static str,
    /// A stepped parameter's values by name: `min` is the first, `min + 1` the next…
    #[serde(skip_serializing_if = "<[_]>::is_empty")]
    pub choices: &'static [&'static str],
    /// Written by the effect, read by the app (gain reduction): not set from outside or saved.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub meter: bool,
    /// What it does and how to set it, in a sentence.
    #[serde(skip_serializing_if = "str::is_empty")]
    pub help: &'static str,
}

impl ParamInfo {
    pub const fn new(id: &'static str, name: &'static str, min: f32, max: f32, default: f32, unit: &'static str) -> Self {
        Self { id, name, min, max, default, unit, choices: &[], meter: false, help: "" }
    }

    /// A parameter that picks one of `choices` (0, 1, 2…).
    pub const fn choice(id: &'static str, name: &'static str, default: usize, choices: &'static [&'static str]) -> Self {
        Self { id, name, min: 0.0, max: choices.len() as f32 - 1.0, default: default as f32, unit: "", choices, meter: false, help: "" }
    }

    /// A value the effect reports (from `min` to `max`), such as gain reduction in dB.
    pub const fn meter(id: &'static str, name: &'static str, min: f32, max: f32, unit: &'static str) -> Self {
        Self { id, name, min, max, default: 0.0, unit, choices: &[], meter: true, help: "" }
    }

    /// The parameter with its explanation.
    pub const fn help(self, help: &'static str) -> Self {
        Self { help, ..self }
    }
}

/// Parameter values for a use, such as "Lead vocal" on the plate.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Preset {
    pub name: &'static str,
    /// When to pick it, in a few words.
    pub description: &'static str,
    /// Parameters it sets, by id; the rest go back to their defaults.
    pub values: &'static [(&'static str, f32)],
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginInfo {
    pub id: &'static str,
    pub name: &'static str,
    /// "reverb", "delay", "dynamics", "color", "eq", "modulation", "voice" (speech clean-up), "utility" (the engine's own, not offered).
    pub category: &'static str,
    /// What it is and what it's for, in a sentence.
    pub description: &'static str,
    /// Situations it suits ("lead vocal", "ballad", "drum bus"…): what an agent searches by.
    #[serde(skip_serializing_if = "<[_]>::is_empty")]
    pub tags: &'static [&'static str],
    /// How to use it live: when to pick it (and when not), starting points, pitfalls, what it pairs with.
    #[serde(skip_serializing_if = "str::is_empty")]
    pub notes: &'static str,
    /// Where it comes from and under what license: our own code, or the open-source project compiled in.
    #[serde(skip_serializing_if = "str::is_empty")]
    pub source: &'static str,
    pub params: &'static [ParamInfo],
    pub presets: &'static [Preset],
}

impl PluginInfo {
    pub fn preset(&self, name: &str) -> Option<&'static Preset>
    where
        Self: 'static,
    {
        self.presets.iter().find(|p| p.name.eq_ignore_ascii_case(name))
    }
}

/// A plugin's parameter values, shared between the control side (which sets them) and the audio
/// thread (which reads them every block). Lock-free: each value is an f32 in an atomic.
pub struct Params {
    values: Box<[AtomicU32]>,
    info: &'static [ParamInfo],
}

impl Params {
    pub fn new(info: &'static [ParamInfo]) -> Self {
        Self { values: info.iter().map(|p| AtomicU32::new(p.default.to_bits())).collect(), info }
    }

    /// The value of parameter `index` (its position in `PluginInfo::params`).
    #[inline]
    pub fn get(&self, index: usize) -> f32 {
        f32::from_bits(self.values[index].load(Ordering::Relaxed))
    }

    /// Sets a parameter, clamped to its range (a choice to a whole number). Any thread.
    pub fn set(&self, index: usize, value: f32) {
        let info = &self.info[index];
        let value = if value.is_finite() { value.clamp(info.min, info.max) } else { info.default };
        let value = if info.choices.is_empty() { value } else { value.round() };
        self.values[index].store(value.to_bits(), Ordering::Relaxed);
    }

    /// The effect reports a meter's value (`ParamInfo::meter`). Audio thread.
    #[inline]
    pub fn report(&self, index: usize, value: f32) {
        self.values[index].store(value.to_bits(), Ordering::Relaxed);
    }

    /// A choice parameter's value as its position.
    #[inline]
    pub fn choice(&self, index: usize) -> usize {
        self.get(index).max(0.0) as usize
    }

    pub fn index_of(&self, id: &str) -> Option<usize> {
        self.info.iter().position(|p| p.id == id)
    }

    pub fn info(&self) -> &'static [ParamInfo] {
        self.info
    }

    pub fn len(&self) -> usize {
        self.values.len()
    }

    pub fn is_empty(&self) -> bool {
        self.values.is_empty()
    }
}

/// Planar audio, one contiguous run of samples per channel, processed in place.
pub struct AudioBlock<'a> {
    data: &'a mut [f32],
    stride: usize,
    frames: usize,
    channels: usize,
}

impl<'a> AudioBlock<'a> {
    /// `data` holds `channels` runs of `stride` samples; the block uses the first `frames` of each.
    pub fn new(data: &'a mut [f32], stride: usize, frames: usize, channels: usize) -> Self {
        assert!(frames <= stride && data.len() >= stride * channels);
        Self { data, stride, frames, channels }
    }

    pub fn frames(&self) -> usize {
        self.frames
    }

    pub fn channels(&self) -> usize {
        self.channels
    }

    #[inline]
    pub fn channel(&self, index: usize) -> &[f32] {
        let start = index * self.stride;
        &self.data[start..start + self.frames]
    }

    #[inline]
    pub fn channel_mut(&mut self, index: usize) -> &mut [f32] {
        let start = index * self.stride;
        &mut self.data[start..start + self.frames]
    }

    /// Each channel in turn.
    pub fn channels_mut(&mut self) -> impl Iterator<Item = &mut [f32]> {
        let frames = self.frames;
        self.data.chunks_exact_mut(self.stride).take(self.channels).map(move |c| &mut c[..frames])
    }

    /// Two channels at once (a stereo effect's left and right), `a < b`.
    pub fn pair_mut(&mut self, a: usize, b: usize) -> (&mut [f32], &mut [f32]) {
        assert!(a < b && b < self.channels);
        let (head, tail) = self.data.split_at_mut(b * self.stride);
        let frames = self.frames;
        (&mut head[a * self.stride..a * self.stride + frames], &mut tail[..frames])
    }
}

pub trait Plugin: Send {
    fn info(&self) -> &'static PluginInfo;

    /// Before the plugin runs, off the audio thread, and again when the sample rate or block size
    /// changes: allocate buffers here. `channels` is how many channels `process` gets.
    fn prepare(&mut self, sample_rate: f32, max_block: usize, channels: usize);

    /// Samples of delay the plugin adds (lookahead, FFT blocks): reported with the slot's latency.
    fn latency(&self) -> u32 {
        0
    }

    /// Processes one block in place. Audio thread: no allocation, locks or system calls.
    fn process(&mut self, audio: &mut AudioBlock, params: &Params);

    /// Asks, before `prepare`, for a key input of `channels` (a sidechain: ducking a room mic under
    /// the singers). False: the effect has none, and `process_keyed` is plain `process`.
    fn use_key(&mut self, _channels: usize) -> bool {
        false
    }

    /// Processes one block keyed from `key` (its level drives the effect instead of the input's).
    fn process_keyed(&mut self, audio: &mut AudioBlock, _key: &AudioBlock, params: &Params) {
        self.process(audio, params)
    }

    /// Called for every slot before any slot's `process`, with the block's input: an effect that
    /// runs elsewhere (an installed plugin in its own process) starts on it here, so several work
    /// at once. Audio thread rules apply.
    fn start(&mut self, _audio: &AudioBlock) {}

    /// The time the effect itself took for the last block, when that isn't the time `process`
    /// took (an installed plugin in its own process).
    fn own_time(&self) -> Option<std::time::Duration> {
        None
    }

    /// Clears tails and delay lines. Audio thread rules apply.
    fn reset(&mut self) {}

    /// What `set_state` needs to bring the plugin back after a restart (beyond its parameters).
    fn state(&self) -> Value {
        Value::Null
    }

    fn set_state(&mut self, _state: &Value) {}
}

/// A parameter followed smoothly, so a fader move doesn't click: one-pole, ~10 ms.
#[derive(Default, Clone)]
pub struct Smoothed {
    value: f32,
    coefficient: f32,
    primed: bool,
}

impl Smoothed {
    pub fn prepare(&mut self, sample_rate: f32) {
        self.prepare_with(sample_rate, 0.010);
    }

    /// Follows with a time constant of `seconds` (slower for delay times, faster for gains).
    pub fn prepare_with(&mut self, sample_rate: f32, seconds: f32) {
        self.coefficient = (-1.0 / (seconds * sample_rate).max(1.0)).exp();
    }

    /// Jumps to the next target instead of gliding (after a reset).
    pub fn unprime(&mut self) {
        self.primed = false;
    }

    pub fn value(&self) -> f32 {
        self.value
    }

    /// Close enough to `target` that recomputing filters from it would change nothing audible.
    #[inline]
    pub fn settled(&self, target: f32) -> bool {
        self.primed && (self.value - target).abs() <= 1e-5 * target.abs().max(1.0)
    }

    /// `steps` samples' worth of smoothing at once, for values read once per few samples.
    #[inline]
    pub fn next_steps(&mut self, target: f32, steps: usize) -> f32 {
        if !self.primed {
            self.value = target;
            self.primed = true;
        }
        self.value = target + (self.value - target) * self.coefficient.powi(steps as i32);
        if self.settled(target) {
            self.value = target;
        }
        self.value
    }

    /// The next value towards `target`, one per sample.
    #[inline]
    pub fn next(&mut self, target: f32) -> f32 {
        if !self.primed {
            self.value = target;
            self.primed = true;
        }
        self.value = target + (self.value - target) * self.coefficient;
        self.value
    }
}

// ---------- built-in effects ----------

pub struct Passthrough;

static PASSTHROUGH: PluginInfo = PluginInfo {
    id: "passthrough",
    name: "Passthrough",
    category: "utility",
    description: "Passes the signal through unchanged: for testing a slot's routing.",
    tags: &["test", "routing check"],
    notes: "Use it to check a new slot's routing and latency before choosing an effect.",
    source: "Church Hub's own Rust.",
    params: &[],
    presets: &[],
};

impl Plugin for Passthrough {
    fn info(&self) -> &'static PluginInfo {
        &PASSTHROUGH
    }
    fn prepare(&mut self, _: f32, _: usize, _: usize) {}
    fn process(&mut self, _: &mut AudioBlock, _: &Params) {}
}

#[derive(Default)]
pub struct Gain {
    gain: Smoothed,
}

static GAIN: PluginInfo = PluginInfo {
    id: "gain",
    name: "Gain",
    category: "utility",
    description: "Turns the signal up or down.",
    tags: &["level", "trim"],
    notes: "A clean level change on the USB path; mostly for tests.",
    source: "Church Hub's own Rust.",
    params: &[ParamInfo::new("gain", "Gain", -60.0, 12.0, 0.0, "dB")],
    presets: &[],
};

impl Plugin for Gain {
    fn info(&self) -> &'static PluginInfo {
        &GAIN
    }

    fn prepare(&mut self, sample_rate: f32, _: usize, _: usize) {
        self.gain.prepare(sample_rate);
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        let target = db_to_gain(params.get(0));
        let frames = audio.frames();
        let channels = audio.channels();
        for i in 0..frames {
            let g = self.gain.next(target);
            for c in 0..channels {
                audio.channel_mut(c)[i] *= g;
            }
        }
    }
}

/// A fixed delay that reports itself as latency: what a lookahead effect looks like to the engine.
#[derive(Default)]
pub struct Lookahead {
    line: Vec<Vec<f32>>,
    position: usize,
    delay: usize,
}

static LOOKAHEAD: PluginInfo = PluginInfo {
    id: "lookahead-test",
    name: "Lookahead (test)",
    category: "utility",
    description: "Delays the signal by 2 ms and reports it as latency: for testing latency reporting.",
    tags: &["test"],
    notes: "Only for testing how the app shows an effect's latency.",
    source: "Church Hub's own Rust (a test effect).",
    params: &[],
    presets: &[],
};

impl Plugin for Lookahead {
    fn info(&self) -> &'static PluginInfo {
        &LOOKAHEAD
    }

    fn prepare(&mut self, sample_rate: f32, _: usize, channels: usize) {
        self.delay = (sample_rate * 0.002) as usize; // 2 ms
        self.line = vec![vec![0.0; self.delay.max(1)]; channels];
        self.position = 0;
    }

    fn latency(&self) -> u32 {
        self.delay as u32
    }

    fn process(&mut self, audio: &mut AudioBlock, _: &Params) {
        if self.delay == 0 {
            return;
        }
        let start = self.position;
        for (c, channel) in audio.channels_mut().enumerate() {
            let line = &mut self.line[c];
            let mut p = start;
            for sample in channel.iter_mut() {
                std::mem::swap(sample, &mut line[p]);
                p = if p + 1 == line.len() { 0 } else { p + 1 };
            }
        }
        self.position = (start + audio.frames()) % self.delay;
    }

    fn reset(&mut self) {
        for line in &mut self.line {
            line.fill(0.0);
        }
    }
}

#[inline]
pub fn db_to_gain(db: f32) -> f32 {
    if db <= -60.0 {
        0.0
    } else {
        10f32.powf(db / 20.0)
    }
}

/// The effects the engine can load, by id: the host effects library (`crate::fx`) and the
/// utilities above.
pub fn create(id: &str) -> Option<Box<dyn Plugin>> {
    Some(match id {
        "passthrough" => Box::new(Passthrough),
        "gain" => Box::<Gain>::default(),
        "lookahead-test" => Box::<Lookahead>::default(),
        _ => return crate::fx::create(id),
    })
}

/// Every effect, the library first (the app offers them in this order).
pub fn catalog() -> Vec<&'static PluginInfo> {
    crate::fx::infos().chain([&PASSTHROUGH, &GAIN, &LOOKAHEAD]).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn params_clamp_and_fall_back_to_the_default() {
        let params = Params::new(GAIN.params);
        params.set(0, 40.0);
        assert_eq!(params.get(0), 12.0);
        params.set(0, f32::NAN);
        assert_eq!(params.get(0), 0.0);
        assert_eq!(params.index_of("gain"), Some(0));
    }

    #[test]
    fn lookahead_delays_by_the_latency_it_reports() {
        let mut plugin = Lookahead::default();
        plugin.prepare(48_000.0, 64, 1);
        let latency = plugin.latency() as usize;
        assert_eq!(latency, 96);
        let params = Params::new(LOOKAHEAD.params);
        let mut out = Vec::new();
        for block in 0..4 {
            let mut data: Vec<f32> = (0..64).map(|i| (block * 64 + i) as f32).collect();
            plugin.process(&mut AudioBlock::new(&mut data, 64, 64, 1), &params);
            out.extend(data);
        }
        assert!(out[..latency].iter().all(|&s| s == 0.0));
        assert_eq!(out[latency], 0.0);
        assert_eq!(out[latency + 10], 10.0);
        assert_eq!(out[255], (255 - latency) as f32);
    }

    #[test]
    fn every_catalog_entry_can_be_created() {
        assert!(catalog().iter().all(|info| create(info.id).is_some()));
    }
}
