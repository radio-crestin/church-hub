//! Hall and drum room: an 8-channel feedback delay network (Jot & Chaigne 1991; Stautner &
//! Puckette 1982) fed by four multichannel diffusion steps, as described in Geraint Luff's "Let's
//! write a reverb" (Signalsmith Audio, ADC 2021). Householder feedback, Hadamard diffusion, a
//! damping low-pass and a slow random wander on every line (no metallic ringing). The room adds
//! early reflections. Written from the published designs, not from their code.

use super::{blend, widen, Stereo, CONTROL_STEP};
use crate::dsp::mix::{hadamard, householder};
use crate::dsp::random::{Rng, Wander};
use crate::dsp::{decay_gain, DelayLine, OnePole, Svf, SvfMode};
use crate::plugin::{AudioBlock, ParamInfo, Params, Plugin, PluginInfo, Preset, Smoothed};

const N: usize = 8;
const STEPS: usize = 4;
const MAX_SIZE: f32 = 1.5;
const MAX_PREDELAY: f32 = 0.2;
/// The deepest line wander, in seconds, at 100% modulation.
const WANDER_DEPTH: f32 = 0.0004;

const PREDELAY: usize = 0;
const DECAY: usize = 1;
const SIZE: usize = 2;
const DAMPING: usize = 3;
const LOW_CUT: usize = 4;
const HIGH_CUT: usize = 5;
const EARLY: usize = 6;
const MODULATION: usize = 7;
const WIDTH: usize = 8;
const MIX: usize = 9;
const COUNT: usize = 10;

static HALL_PARAMS: [ParamInfo; COUNT] = [
    ParamInfo::new("predelay", "Pre-delay", 0.0, 200.0, 25.0, "ms").help("Gap before the reverb: 20-50 ms keeps the source in front (hall), 0-10 ms for drums (room)."),
    ParamInfo::new("decay", "Decay", 0.8, 10.0, 2.4, "s").help("Reverb time (RT60): halls 2-3 s for vocals, 3-5 s for choirs; rooms 0.4-1 s for drums."),
    ParamInfo::new("size", "Size", 50.0, 150.0, 100.0, "%").help("Size of the space: larger spreads the reflections and smooths the tail; changes glide without clicks."),
    ParamInfo::new("damping", "Damping", 1000.0, 16000.0, 5500.0, "Hz").help("Air absorption in the tail: lower is darker and further away."),
    ParamInfo::new("lowCut", "Low cut", 20.0, 600.0, 150.0, "Hz").help("Keeps the reverb out of the low end: 150-250 Hz for halls, 80-200 Hz for drum rooms."),
    ParamInfo::new("highCut", "High cut", 2000.0, 20000.0, 9000.0, "Hz").help("Softens the top going in: tames sibilance and cymbal splash in the reverb."),
    ParamInfo::new("early", "Early", 0.0, 100.0, 20.0, "%").help("Level of the first reflections: higher sounds closer and more like a room, lower more diffuse."),
    ParamInfo::new("modulation", "Modulation", 0.0, 100.0, 40.0, "%").help("Slow movement that keeps long tails from ringing: 30-50% for halls, 0-20% on drums."),
    ParamInfo::new("width", "Width", 0.0, 100.0, 100.0, "%").help("Stereo width of the reverb: 0 mono, 100 full."),
    ParamInfo::new("mix", "Mix", 0.0, 100.0, 100.0, "%").help("Wet/dry: keep 100% on a send."),
];

static ROOM_PARAMS: [ParamInfo; COUNT] = [
    ParamInfo::new("predelay", "Pre-delay", 0.0, 100.0, 4.0, "ms").help("Gap before the reverb: 20-50 ms keeps the source in front (hall), 0-10 ms for drums (room)."),
    ParamInfo::new("decay", "Decay", 0.2, 3.0, 0.8, "s").help("Reverb time (RT60): halls 2-3 s for vocals, 3-5 s for choirs; rooms 0.4-1 s for drums."),
    ParamInfo::new("size", "Size", 50.0, 150.0, 100.0, "%").help("Size of the space: larger spreads the reflections and smooths the tail; changes glide without clicks."),
    ParamInfo::new("damping", "Damping", 1000.0, 16000.0, 8000.0, "Hz").help("Air absorption in the tail: lower is darker and further away."),
    ParamInfo::new("lowCut", "Low cut", 20.0, 600.0, 80.0, "Hz").help("Keeps the reverb out of the low end: 150-250 Hz for halls, 80-200 Hz for drum rooms."),
    ParamInfo::new("highCut", "High cut", 2000.0, 20000.0, 14000.0, "Hz").help("Softens the top going in: tames sibilance and cymbal splash in the reverb."),
    ParamInfo::new("early", "Early", 0.0, 100.0, 70.0, "%").help("Level of the first reflections: higher sounds closer and more like a room, lower more diffuse."),
    ParamInfo::new("modulation", "Modulation", 0.0, 100.0, 15.0, "%").help("Slow movement that keeps long tails from ringing: 30-50% for halls, 0-20% on drums."),
    ParamInfo::new("width", "Width", 0.0, 100.0, 100.0, "%").help("Stereo width of the reverb: 0 mono, 100 full."),
    ParamInfo::new("mix", "Mix", 0.0, 100.0, 100.0, "%").help("Wet/dry: keep 100% on a send."),
];

static HALL_PRESETS: [Preset; 4] = [
    Preset { name: "Vocal hall", description: "Lush hall behind ballads and pads, low end kept clean", values: &[("predelay", 35.0), ("decay", 2.4), ("damping", 5500.0), ("lowCut", 200.0)] },
    Preset { name: "Concert hall", description: "Big natural hall for choirs, strings and acoustic sets", values: &[("predelay", 25.0), ("decay", 3.2), ("size", 130.0), ("damping", 4500.0), ("lowCut", 120.0), ("early", 35.0)] },
    Preset { name: "Church", description: "Long, dark space for worship and slow songs", values: &[("predelay", 45.0), ("decay", 5.0), ("size", 150.0), ("damping", 3500.0), ("lowCut", 150.0), ("modulation", 30.0)] },
    Preset { name: "Small hall", description: "Short hall that gives a band's mix one shared space", values: &[("predelay", 15.0), ("decay", 1.5), ("size", 75.0), ("damping", 7000.0), ("lowCut", 180.0), ("early", 30.0)] },
];

static ROOM_PRESETS: [Preset; 4] = [
    Preset { name: "Drum room", description: "Tight room that makes a close-miked kit sound like one kit", values: &[("decay", 0.8), ("size", 100.0), ("damping", 8000.0), ("early", 70.0)] },
    Preset { name: "Snare room", description: "Short bright room for a snare without a long tail", values: &[("predelay", 0.0), ("decay", 0.5), ("size", 70.0), ("damping", 10000.0), ("lowCut", 180.0), ("early", 80.0)] },
    Preset { name: "Live room", description: "Bigger room with a little more tail for toms and guitars", values: &[("predelay", 8.0), ("decay", 1.3), ("size", 130.0), ("damping", 6500.0), ("early", 55.0)] },
    Preset { name: "Vocal booth", description: "Just a little air around a dry voice or speech", values: &[("predelay", 2.0), ("decay", 0.35), ("size", 55.0), ("damping", 9000.0), ("lowCut", 150.0), ("early", 60.0)] },
];

pub static HALL_INFO: PluginInfo = PluginInfo {
    id: "hall",
    name: "Hall",
    category: "reverb",
    description: "Smooth, dense hall from an 8-line feedback delay network: ballads, choirs, a shared space for the band.",
    tags: &["ballad", "choir", "strings", "piano", "pads", "worship", "acoustic set", "big space", "vocal reverb"],
    notes: "A big, lush space for ballads, choirs, strings, piano and pads, or one shared hall for a whole acoustic set. Darker and longer than the plate: it puts sources behind the speakers rather than next to the voice. Vocal hall for slow vocals, Concert hall for choir and strings, Church for worship ballads, Small hall to give a band one shared space. Live, keep the low cut at 150-250 Hz and damping at 4-6 kHz so it doesn't wash the low end or ring. In an already reverberant venue a hall just blurs everything: shorter decay or less level. For fast songs use the plate or the room.",
    source: "Church Hub's own Rust, written from the FDN reverb literature (Jot & Chaigne 1991) and Signalsmith's ADC 2021 talk.",
    params: &HALL_PARAMS,
    presets: &HALL_PRESETS,
};

pub static ROOM_INFO: PluginInfo = PluginInfo {
    id: "room",
    name: "Drum Room",
    category: "reverb",
    description: "Short room with strong early reflections: glues a close-miked drum kit into one space.",
    tags: &["drums", "drum kit", "snare", "toms", "close-miked kit", "guitar amp", "small room", "vocal booth", "speech", "ambience", "glue"],
    notes: "Makes close-miked sources sound like one room: send the whole kit at a low level (more snare and toms, little kick) with Drum room. Short and dense with strong early reflections, it adds size and glue without an audible tail. Snare room for a tight, bright snare; Live room for a bigger rock kit, guitar amps or a band; Vocal booth for a little air on a dry voice or speech, where a plate would be too obvious. Keep the kick out of it (or the low cut high) so the low end stays tight.",
    source: "Church Hub's own Rust, written from the FDN reverb literature (Jot & Chaigne 1991) and Signalsmith's ADC 2021 talk.",
    params: &ROOM_PARAMS,
    presets: &ROOM_PRESETS,
};

/// How a space is built: line lengths and diffusion in seconds at 100% size.
struct Shape {
    shortest: f32,
    longest: f32,
    diffusion: f32,
    /// Early reflections: (seconds, gain), alternating sides.
    early: &'static [(f32, f32)],
}

const HALL: Shape = Shape {
    shortest: 0.047,
    longest: 0.118,
    diffusion: 0.060,
    early: &[(0.0071, 0.6), (0.0113, 0.55), (0.0187, 0.5), (0.0239, 0.45), (0.0313, 0.4), (0.0397, 0.35), (0.0461, 0.3), (0.0553, 0.25)],
};

const ROOM: Shape = Shape {
    shortest: 0.011,
    longest: 0.034,
    diffusion: 0.016,
    early: &[
        (0.0019, 0.85),
        (0.0031, 0.8),
        (0.0047, 0.72),
        (0.0059, 0.66),
        (0.0076, 0.6),
        (0.0091, 0.53),
        (0.0113, 0.47),
        (0.0131, 0.42),
        (0.0157, 0.36),
        (0.0179, 0.31),
        (0.0211, 0.26),
        (0.0239, 0.22),
    ],
};

#[derive(Default)]
struct DiffusionStep {
    lines: Vec<DelayLine>,
    /// Seconds at 100% size.
    delays: [f32; N],
    flips: [f32; N],
}

impl DiffusionStep {
    fn new(range: f32, sample_rate: f32, rng: &mut Rng) -> Self {
        // Each channel's delay falls in its own part of the range, so they spread evenly.
        let delays = std::array::from_fn(|c| range * (c as f32 + rng.next_unit()) / N as f32);
        let flips = std::array::from_fn(|_| if rng.next_u32() & 1 == 0 { 1.0 } else { -1.0 });
        let max = (range * MAX_SIZE * sample_rate) as usize + 4;
        Self { lines: (0..N).map(|_| DelayLine::new(max)).collect(), delays, flips }
    }

    #[inline]
    fn process(&mut self, x: &mut [f32; N], samples_per_second: f32) {
        let mut out = [0.0; N];
        for c in 0..N {
            let line = &mut self.lines[c];
            line.write(x[c]);
            out[c] = line.read_cubic(self.delays[c] * samples_per_second + 2.0);
        }
        // Shuffle and flip so each step mixes differently, then spread every channel over all.
        for c in 0..N {
            x[c] = out[(c + 3) % N] * self.flips[c];
        }
        hadamard(x);
    }

    fn clear(&mut self) {
        self.lines.iter_mut().for_each(DelayLine::clear);
    }
}

pub struct FdnReverb {
    info: &'static PluginInfo,
    shape: &'static Shape,
    sample_rate: f32,
    stereo: Stereo,
    predelay: [DelayLine; 2],
    low_cut: [Svf; 2],
    high_cut: [OnePole; 2],
    steps: Vec<DiffusionStep>,
    lines: Vec<DelayLine>,
    /// Seconds at 100% size.
    lengths: [f32; N],
    damping: [OnePole; N],
    wander: [Wander; N],
    wander_rates: [f32; N],
    smooth: [Smoothed; COUNT],
    filters_due: usize,
}

impl FdnReverb {
    fn new(info: &'static PluginInfo, shape: &'static Shape) -> Self {
        Self {
            info,
            shape,
            sample_rate: 48_000.0,
            stereo: Stereo::default(),
            predelay: Default::default(),
            low_cut: Default::default(),
            high_cut: Default::default(),
            steps: Vec::new(),
            lines: Vec::new(),
            lengths: [0.0; N],
            damping: Default::default(),
            wander: std::array::from_fn(|c| Wander::new(0x9E37 + 7919 * c as u32)),
            wander_rates: [0.0; N],
            smooth: Default::default(),
            filters_due: 0,
        }
    }

    pub fn hall() -> Self {
        Self::new(&HALL_INFO, &HALL)
    }

    pub fn room() -> Self {
        Self::new(&ROOM_INFO, &ROOM)
    }

    fn set_filters(&mut self, damping: f32, low_cut: f32, high_cut: f32) {
        let sr = self.sample_rate;
        self.damping.iter_mut().for_each(|f| f.set(damping, sr));
        self.low_cut.iter_mut().for_each(|f| f.set(SvfMode::HighPass, low_cut, 0.707, 0.0, sr));
        self.high_cut.iter_mut().for_each(|f| f.set(high_cut, sr));
    }

    fn run(&mut self, left: &mut [f32], right: &mut [f32], targets: &[f32; COUNT]) {
        let sr = self.sample_rate;
        let early_taps = self.shape.early;
        for i in 0..left.len() {
            if self.filters_due == 0 {
                if [DAMPING, LOW_CUT, HIGH_CUT].iter().any(|&p| !self.smooth[p].settled(targets[p])) {
                    let damping = self.smooth[DAMPING].next_steps(targets[DAMPING], CONTROL_STEP);
                    let low_cut = self.smooth[LOW_CUT].next_steps(targets[LOW_CUT], CONTROL_STEP);
                    let high_cut = self.smooth[HIGH_CUT].next_steps(targets[HIGH_CUT], CONTROL_STEP);
                    self.set_filters(damping, low_cut, high_cut);
                }
                self.filters_due = CONTROL_STEP;
            }
            self.filters_due -= 1;

            let predelay = self.smooth[PREDELAY].next(targets[PREDELAY]) * 0.001 * sr;
            let rt60 = self.smooth[DECAY].next(targets[DECAY]);
            let size = self.smooth[SIZE].next(targets[SIZE]) * 0.01;
            let early = self.smooth[EARLY].next(targets[EARLY]) * 0.01;
            let depth = self.smooth[MODULATION].next(targets[MODULATION]) * 0.01 * WANDER_DEPTH * sr;
            let width = self.smooth[WIDTH].next(targets[WIDTH]) * 0.01;
            let mix = self.smooth[MIX].next(targets[MIX]) * 0.01;
            let samples_per_second = size * sr;

            let (dry_l, dry_r) = (left[i], right[i]);
            let mut input = [0.0; 2];
            for (side, dry) in [dry_l, dry_r].into_iter().enumerate() {
                self.predelay[side].write(dry);
                let x = self.predelay[side].read_cubic(predelay + 2.0);
                input[side] = self.high_cut[side].low_pass(self.low_cut[side].process(x));
            }

            // Early reflections straight from the (filtered) input, alternating sides.
            let mut reflections = [0.0f32; 2];
            if early > 0.0 {
                for (k, &(seconds, gain)) in early_taps.iter().enumerate() {
                    let side = k & 1;
                    let from = &self.predelay[side ^ (k >> 2 & 1)];
                    reflections[side] += gain * from.read_cubic(predelay + seconds * samples_per_second + 2.0);
                }
            }

            let mut x: [f32; N] = std::array::from_fn(|c| input[c & 1] * if c & 2 == 0 { 1.0 } else { -1.0 });
            for step in self.steps.iter_mut() {
                step.process(&mut x, samples_per_second);
            }

            let mut out = [0.0; N];
            let mut feedback = [0.0; N];
            for c in 0..N {
                let length = self.lengths[c] * samples_per_second;
                let wander = self.wander[c].next(self.wander_rates[c]) * depth;
                out[c] = self.lines[c].read_cubic(length + wander + 2.0);
                feedback[c] = self.damping[c].low_pass(out[c]) * decay_gain(length, rt60, sr);
            }
            householder(&mut feedback);
            for c in 0..N {
                self.lines[c].write(x[c] + feedback[c]);
            }

            let late_l = out[0] - out[2] + out[4] - out[6];
            let late_r = out[1] - out[3] + out[5] - out[7];
            let wet_l = 0.5 * late_l + 0.35 * early * reflections[0];
            let wet_r = 0.5 * late_r + 0.35 * early * reflections[1];
            let (wet_l, wet_r) = widen(wet_l, wet_r, width);
            left[i] = blend(dry_l, wet_l, mix);
            right[i] = blend(dry_r, wet_r, mix);
        }
    }
}

impl Plugin for FdnReverb {
    fn info(&self) -> &'static PluginInfo {
        self.info
    }

    fn prepare(&mut self, sample_rate: f32, max_block: usize, _channels: usize) {
        self.sample_rate = sample_rate;
        self.stereo.prepare(max_block);
        let longest_early = self.shape.early.iter().map(|e| e.0).fold(0.0, f32::max);
        let predelay_samples = ((MAX_PREDELAY + longest_early * MAX_SIZE) * sample_rate) as usize + 8;
        self.predelay = [DelayLine::new(predelay_samples), DelayLine::new(predelay_samples)];
        let mut rng = Rng::new(0x5EED_2021);
        // Diffusion ranges halve each step: the first spreads widest.
        self.steps = (0..STEPS).map(|s| DiffusionStep::new(self.shape.diffusion / (1 << s) as f32, sample_rate, &mut rng)).collect();
        let ratio = self.shape.longest / self.shape.shortest;
        self.lengths = std::array::from_fn(|c| {
            let jitter = 1.0 + 0.04 * rng.next_bipolar();
            self.shape.shortest * ratio.powf(c as f32 / (N - 1) as f32) * jitter
        });
        let wander_max = (WANDER_DEPTH * sample_rate) as usize + 4;
        self.lines = self.lengths.iter().map(|&l| DelayLine::new((l * MAX_SIZE * sample_rate) as usize + wander_max)).collect();
        self.wander_rates = std::array::from_fn(|c| (0.35 + 0.11 * c as f32) / sample_rate);
        for (i, smoother) in self.smooth.iter_mut().enumerate() {
            let seconds = match i {
                PREDELAY | SIZE => 0.25,
                _ => 0.02,
            };
            smoother.prepare_with(sample_rate, seconds);
            smoother.unprime();
        }
        let p = self.info.params;
        self.set_filters(p[DAMPING].default, p[LOW_CUT].default, p[HIGH_CUT].default);
        self.filters_due = 0;
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        let targets: [f32; COUNT] = std::array::from_fn(|i| params.get(i));
        let mut stereo = std::mem::take(&mut self.stereo);
        stereo.run(audio, |left, right| self.run(left, right, &targets));
        self.stereo = stereo;
    }

    fn reset(&mut self) {
        self.predelay.iter_mut().for_each(DelayLine::clear);
        self.low_cut.iter_mut().for_each(Svf::reset);
        self.high_cut.iter_mut().for_each(OnePole::reset);
        self.steps.iter_mut().for_each(DiffusionStep::clear);
        self.lines.iter_mut().for_each(DelayLine::clear);
        self.damping.iter_mut().for_each(OnePole::reset);
    }
}
