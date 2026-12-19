//! Chorus and vocal doubler on modulated delay lines (cubic interpolation, so the modulation
//! doesn't dull the highs). Chorus: two voices a side on quadrature sine LFOs. Doubler: one voice
//! a side at different delays, each drifting slowly at random — the small timing and pitch
//! differences of a singer double-tracking, panned left and right.

use super::{blend, widen, Stereo};
use crate::dsp::random::{Lfo, Wander};
use crate::dsp::{DelayLine, OnePole};
use crate::plugin::{AudioBlock, ParamInfo, Params, Plugin, PluginInfo, Preset, Smoothed};

const MODE: usize = 0;
const RATE: usize = 1;
const DEPTH: usize = 2;
const DELAY: usize = 3;
const WIDTH: usize = 4;
const MIX: usize = 5;

const MAX_DELAY: f32 = 0.06;
/// The deepest sweep at 100% depth, in seconds: chorus and doubler.
const CHORUS_DEPTH: f32 = 0.003;
const DOUBLER_DEPTH: f32 = 0.0025;

static PARAMS: [ParamInfo; 6] = [
    ParamInfo::choice("mode", "Mode", 1, &["Chorus", "Doubler"]).help("Doubler: random, natural double-tracking; Chorus: classic sine-modulated chorus."),
    ParamInfo::new("rate", "Rate", 0.05, 3.0, 0.6, "Hz").help("Modulation speed, in Hz."),
    ParamInfo::new("depth", "Depth", 0.0, 100.0, 40.0, "%").help("How far the voices drift: more is wider and more obvious."),
    ParamInfo::new("delay", "Delay", 5.0, 40.0, 16.0, "ms").help("Base delay of the extra voices: 12-25 ms for doubling, 7-12 ms for chorus."),
    ParamInfo::new("width", "Width", 0.0, 100.0, 100.0, "%").help("Stereo spread of the voices."),
    ParamInfo::new("mix", "Mix", 0.0, 100.0, 35.0, "%").help("Wet/dry: 30-45% for doubling as an insert, 100% on a send."),
];

static PRESETS: [Preset; 5] = [
    Preset { name: "Vocal double", description: "A second take of the singer, left and right", values: &[("mode", 1.0), ("rate", 0.6), ("depth", 40.0), ("delay", 16.0), ("mix", 35.0)] },
    Preset { name: "Wide double", description: "Bigger, wider doubling for choruses of a song", values: &[("mode", 1.0), ("rate", 0.8), ("depth", 60.0), ("delay", 24.0), ("mix", 45.0)] },
    Preset { name: "Backing thickener", description: "Makes two backing singers sound like four", values: &[("mode", 1.0), ("rate", 1.0), ("depth", 50.0), ("delay", 20.0), ("mix", 50.0)] },
    Preset { name: "Classic chorus", description: "Shimmering chorus for clean guitar and keys", values: &[("mode", 0.0), ("rate", 0.8), ("depth", 50.0), ("delay", 10.0), ("mix", 50.0)] },
    Preset { name: "Subtle chorus", description: "Just a little movement on a vocal or pad", values: &[("mode", 0.0), ("rate", 0.4), ("depth", 25.0), ("delay", 12.0), ("mix", 25.0)] },
];

pub static INFO: PluginInfo = PluginInfo {
    id: "chorus",
    name: "Chorus / Doubler",
    category: "modulation",
    description: "Vocal doubler or classic chorus: thickens and widens voices, guitars and keys.",
    tags: &["backing vocals", "lead vocal", "double tracking", "width", "clean guitar", "keys", "pads", "chorus of a song"],
    notes: "Doubler: a second 'take' of the voice, left and right, from small random timing and pitch differences. It makes one singer sound double-tracked, or two backing singers sound like four. Vocal double at 30-40% mix; Wide double for a song's chorus. Chorus mode is the classic shimmer for clean guitar, keys and pads. Keep a lead vocal's doubling subtle, since it can sound phasey in mono: check it if the PA is mono. Pairs well with the plate on backing vocals.",
    source: "Church Hub's own Rust, written from standard modulated-delay design.",
    params: &PARAMS,
    presets: &PRESETS,
};

#[derive(Default)]
pub struct Chorus {
    sample_rate: f32,
    stereo: Stereo,
    lines: [DelayLine; 2],
    lfo: Lfo,
    wander: [Wander; 2],
    tone: [OnePole; 2],
    smooth: [Smoothed; 6],
}

impl Chorus {
    fn run(&mut self, left: &mut [f32], right: &mut [f32], targets: &[f32; 6]) {
        let sr = self.sample_rate;
        let doubler = targets[MODE] >= 0.5;
        let step = Lfo::step(std::f32::consts::TAU * targets[RATE] / sr);
        let wander_step = targets[RATE] * 1.5 / sr;
        for i in 0..left.len() {
            let depth = self.smooth[DEPTH].next(targets[DEPTH]) * 0.01;
            let delay = self.smooth[DELAY].next(targets[DELAY]) * 0.001 * sr;
            let width = self.smooth[WIDTH].next(targets[WIDTH]) * 0.01;
            let mix = self.smooth[MIX].next(targets[MIX]) * 0.01;
            let (dry_l, dry_r) = (left[i], right[i]);
            self.lines[0].write(dry_l);
            self.lines[1].write(dry_r);
            let (wet_l, wet_r) = if doubler {
                let sweep = DOUBLER_DEPTH * sr * depth;
                let l = self.lines[0].read_cubic(delay * 0.8 + sweep * (1.0 + self.wander[0].next(wander_step)));
                let r = self.lines[1].read_cubic(delay * 1.25 + sweep * (1.0 + self.wander[1].next(wander_step * 1.3)));
                (self.tone[0].low_pass(l), self.tone[1].low_pass(r))
            } else {
                let sweep = 0.5 * CHORUS_DEPTH * sr * depth;
                let (sin, cos) = self.lfo.next(step);
                let centre = delay + sweep;
                let l = 0.5 * (self.lines[0].read_cubic(centre + sweep * sin) + self.lines[0].read_cubic(centre - sweep * sin));
                let r = 0.5 * (self.lines[1].read_cubic(centre + sweep * cos) + self.lines[1].read_cubic(centre - sweep * cos));
                (l, r)
            };
            let (wet_l, wet_r) = widen(wet_l, wet_r, width);
            left[i] = blend(dry_l, wet_l, mix);
            right[i] = blend(dry_r, wet_r, mix);
        }
    }
}

impl Plugin for Chorus {
    fn info(&self) -> &'static PluginInfo {
        &INFO
    }

    fn prepare(&mut self, sample_rate: f32, max_block: usize, _channels: usize) {
        self.sample_rate = sample_rate;
        self.stereo.prepare(max_block);
        let capacity = (MAX_DELAY * 1.3 * sample_rate) as usize;
        self.lines = [DelayLine::new(capacity), DelayLine::new(capacity)];
        self.lfo = Lfo::default();
        self.wander = [Wander::new(31), Wander::new(977)];
        self.tone = [OnePole::new(9000.0, sample_rate), OnePole::new(8500.0, sample_rate)];
        for smoother in self.smooth.iter_mut() {
            smoother.prepare_with(sample_rate, 0.03);
            smoother.unprime();
        }
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        let targets: [f32; 6] = std::array::from_fn(|i| params.get(i));
        let mut stereo = std::mem::take(&mut self.stereo);
        stereo.run(audio, |left, right| self.run(left, right, &targets));
        self.stereo = stereo;
    }

    fn reset(&mut self) {
        self.lines.iter_mut().for_each(DelayLine::clear);
        self.tone.iter_mut().for_each(OnePole::reset);
    }
}
