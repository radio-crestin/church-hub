//! Tempo delay and slapback: a stereo feedback delay with filters in the loop (each repeat darker
//! and thinner, like a tape or analog echo), ducking (repeats step back while the singer sings),
//! an optional slow wobble, and click-free time changes: a new time crossfades to a second read
//! head instead of sliding the pitch.

use super::{blend, widen, Stereo, CONTROL_STEP};
use crate::dsp::random::Wander;
use crate::dsp::{to_db, DelayLine, Follower, Svf, SvfMode};
use crate::plugin::{AudioBlock, ParamInfo, Params, Plugin, PluginInfo, Preset, Smoothed};

const MAX_SECONDS: f32 = 3.0;
const CROSSFADE_SECONDS: f32 = 0.05;
/// The wobble's deepest swing of the delay time, in seconds.
const WOBBLE_DEPTH: f32 = 0.0006;

/// Note values a tempo delay can follow, as beats.
const DIVISIONS: [f32; 8] = [1.0, 0.75, 0.5, 2.0 / 3.0, 1.0 / 3.0, 0.25, 2.0, 1.5];
const DIVISION_NAMES: [&str; 8] = ["1/4", "1/8 dotted", "1/8", "1/4 triplet", "1/8 triplet", "1/16", "1/2", "1/4 dotted"];

/// Where each control sits in `Echo::run`'s values, whatever its position in the effect's list.
const TIME: usize = 0;
const FEEDBACK: usize = 1;
const MODE: usize = 2;
const LOW_CUT: usize = 3;
const HIGH_CUT: usize = 4;
const DUCK: usize = 5;
const WOBBLE: usize = 6;
const SPREAD: usize = 7;
const MIX: usize = 8;
/// The tempo delay's division (its `TIME` is the tempo in BPM).
const DIVISION: usize = 9;
/// The parameter ids in that order (the slapback's time is "time", the tempo delay's "bpm").
const ORDER: [[&str; 2]; 10] = [
    ["bpm", "time"],
    ["feedback", "feedback"],
    ["mode", "mode"],
    ["lowCut", "lowCut"],
    ["highCut", "highCut"],
    ["duck", "duck"],
    ["wobble", "wobble"],
    ["spread", "spread"],
    ["mix", "mix"],
    ["division", "division"],
];

const MODES: [&str; 3] = ["Stereo", "Ping-pong", "Mono"];

static TEMPO_PARAMS: [ParamInfo; 10] = [
    ParamInfo::new("bpm", "Tempo", 40.0, 240.0, 120.0, "BPM").help("Song tempo in BPM: tap it on the FX page, or set it from the set list."),
    ParamInfo::choice("division", "Division", 2, &DIVISION_NAMES).help("Note value of each repeat at the tempo."),
    ParamInfo::new("feedback", "Feedback", 0.0, 95.0, 30.0, "%").help("How many repeats: 20-35% for vocals, 40-60% for washy throws; keep the slapback low."),
    ParamInfo::choice("mode", "Mode", 0, &MODES).help("Stereo: each side its own; Ping-pong: repeats alternate left and right; Mono: one centred echo."),
    ParamInfo::new("lowCut", "Low cut", 20.0, 1000.0, 200.0, "Hz").help("Thins the repeats so they don't muddy the mix (200-300 Hz)."),
    ParamInfo::new("highCut", "High cut", 1000.0, 20000.0, 5000.0, "Hz").help("Darkens each repeat like tape: 3-6 kHz keeps them behind the voice."),
    ParamInfo::new("duck", "Ducking", 0.0, 100.0, 30.0, "%").help("Lowers the repeats while the input is loud, so they don't cover the words."),
    ParamInfo::new("wobble", "Wobble", 0.0, 100.0, 10.0, "%").help("Slow tape-like pitch drift on the repeats: 0 for a clean digital echo."),
    ParamInfo::new("spread", "Spread", 0.0, 20.0, 0.0, "ms").help("Delays the right side by a few ms for width (Stereo mode)."),
    ParamInfo::new("mix", "Mix", 0.0, 100.0, 100.0, "%").help("Wet/dry: keep 100% on a send."),
];

static SLAPBACK_PARAMS: [ParamInfo; 9] = [
    ParamInfo::new("time", "Time", 40.0, 250.0, 110.0, "ms").help("Echo time: 80-130 ms is the classic slap, 40-70 ms reads as a double."),
    ParamInfo::new("feedback", "Feedback", 0.0, 50.0, 5.0, "%").help("How many repeats: 20-35% for vocals, 40-60% for washy throws; keep the slapback low."),
    ParamInfo::choice("mode", "Mode", 0, &MODES).help("Stereo: each side its own; Ping-pong: repeats alternate left and right; Mono: one centred echo."),
    ParamInfo::new("lowCut", "Low cut", 20.0, 1000.0, 250.0, "Hz").help("Thins the repeats so they don't muddy the mix (200-300 Hz)."),
    ParamInfo::new("highCut", "High cut", 1000.0, 20000.0, 3500.0, "Hz").help("Darkens each repeat like tape: 3-6 kHz keeps them behind the voice."),
    ParamInfo::new("duck", "Ducking", 0.0, 100.0, 0.0, "%").help("Lowers the repeats while the input is loud, so they don't cover the words."),
    ParamInfo::new("wobble", "Wobble", 0.0, 100.0, 15.0, "%").help("Slow tape-like pitch drift on the repeats: 0 for a clean digital echo."),
    ParamInfo::new("spread", "Spread", 0.0, 20.0, 6.0, "ms").help("Delays the right side by a few ms for width (Stereo mode)."),
    ParamInfo::new("mix", "Mix", 0.0, 100.0, 100.0, "%").help("Wet/dry: keep 100% on a send."),
];

static TEMPO_PRESETS: [Preset; 5] = [
    Preset { name: "Vocal eighth", description: "Eighth-note repeats that duck under the words", values: &[("division", 2.0), ("feedback", 30.0), ("highCut", 5000.0), ("duck", 40.0)] },
    Preset { name: "Dotted eighth", description: "The U2/worship guitar and vocal rhythm delay", values: &[("division", 1.0), ("feedback", 38.0), ("highCut", 6000.0), ("duck", 30.0), ("mode", 1.0)] },
    Preset { name: "Quarter throw", description: "Quarter-note echo for the last word of a line", values: &[("division", 0.0), ("feedback", 25.0), ("highCut", 4000.0), ("duck", 10.0)] },
    Preset { name: "Ping-pong", description: "Repeats bouncing left and right", values: &[("division", 2.0), ("feedback", 45.0), ("mode", 1.0), ("highCut", 5500.0), ("duck", 25.0)] },
    Preset { name: "Dark tape echo", description: "Warm, wobbly repeats that fade into the mix", values: &[("division", 0.0), ("feedback", 45.0), ("lowCut", 300.0), ("highCut", 2500.0), ("wobble", 45.0), ("duck", 20.0)] },
];

static SLAPBACK_PRESETS: [Preset; 4] = [
    Preset { name: "Vocal slap", description: "Rockabilly/country slap that thickens a lead vocal", values: &[("time", 110.0), ("feedback", 5.0), ("highCut", 3500.0)] },
    Preset { name: "Short double", description: "Very short slap that reads as a thicker voice", values: &[("time", 60.0), ("feedback", 0.0), ("highCut", 6000.0), ("spread", 10.0)] },
    Preset { name: "Guitar slap", description: "Classic slapback for electric guitar", values: &[("time", 130.0), ("feedback", 12.0), ("highCut", 3000.0), ("lowCut", 200.0)] },
    Preset { name: "Snare slap", description: "Short slap that lifts a snare in a small room", values: &[("time", 80.0), ("feedback", 0.0), ("lowCut", 300.0), ("highCut", 5000.0)] },
];

pub static TEMPO_INFO: PluginInfo = PluginInfo {
    id: "tempo-delay",
    name: "Tempo Delay",
    category: "delay",
    description: "Stereo or ping-pong delay locked to a tempo (tap it in the app), with darker repeats and ducking.",
    tags: &["lead vocal", "vocal throw", "guitar", "worship", "dotted eighth", "ping-pong", "rhythmic delay", "ballad", "song tempo"],
    notes: "A vocal or guitar delay locked to the song: set Tempo from the song's BPM (or tap it on the FX page) and pick the division. Vocal eighth for most songs; Quarter throw to repeat the last word of a line (push the send only on those words); Dotted eighth for worship and U2-style guitars; Dark tape echo for ballads. Ducking keeps the repeats under the singer and lets them bloom in the gaps: 20-40% for vocals. A 200-300 Hz low cut and a 3-6 kHz high cut keep the repeats behind the dry voice. Feedback above 50% builds up fast in a live room. Change the tempo between songs; it crossfades without a click.",
    source: "Church Hub's own Rust, written from standard feedback-delay design.",
    params: &TEMPO_PARAMS,
    presets: &TEMPO_PRESETS,
};

pub static SLAPBACK_INFO: PluginInfo = PluginInfo {
    id: "slapback",
    name: "Slapback",
    category: "delay",
    description: "A single short echo, filtered like tape: thickens vocals and guitars.",
    tags: &["lead vocal", "rockabilly", "country", "rock and roll", "guitar", "snare", "thickening", "double"],
    notes: "One short echo that thickens a voice or guitar without sounding like a delay: classic on rock'n'roll, country and rockabilly vocals and on electric guitar. Start with Vocal slap; Short double (40-70 ms with spread) reads as a thicker voice; Guitar slap for leads; Snare slap to lift a snare in a small room. Keep feedback at 0-15% and the high cut low (3-4 kHz) so it sits behind. Faster songs want shorter times.",
    source: "Church Hub's own Rust, written from standard feedback-delay design.",
    params: &SLAPBACK_PARAMS,
    presets: &SLAPBACK_PRESETS,
};

/// The delay time in seconds from the parameters.
fn delay_seconds(tempo: bool, values: &[f32]) -> f32 {
    if tempo {
        let division = DIVISIONS[(values[DIVISION].max(0.0) as usize).min(DIVISIONS.len() - 1)];
        (60.0 / values[TIME].max(1.0) * division).min(MAX_SECONDS - 0.05)
    } else {
        values[TIME] * 0.001
    }
}

/// One side's delay line with two read heads for crossfading time changes.
#[derive(Default)]
struct Line {
    buffer: DelayLine,
    current: f32,
    next: f32,
    fade: f32,
    low_cut: Svf,
    high_cut: Svf,
}

impl Line {
    /// The output at time `target` (samples), crossfading to it when it changes.
    #[inline]
    fn read(&mut self, target: f32, fade_step: f32, wobble: f32) -> f32 {
        if self.fade == 0.0 && (target - self.current).abs() > 0.5 {
            self.next = target;
            self.fade = fade_step;
        }
        let now = self.buffer.read_cubic(self.current + wobble);
        if self.fade == 0.0 {
            return now;
        }
        let then = self.buffer.read_cubic(self.next + wobble);
        let t = self.fade;
        self.fade += fade_step;
        if self.fade >= 1.0 {
            self.current = self.next;
            self.fade = 0.0;
        }
        now + (then - now) * t
    }

    #[inline]
    fn write(&mut self, x: f32) {
        let filtered = self.high_cut.process(self.low_cut.process(x));
        self.buffer.write(filtered);
    }
}

pub struct Echo {
    info: &'static PluginInfo,
    tempo: bool,
    sample_rate: f32,
    stereo: Stereo,
    lines: [Line; 2],
    ducker: Follower,
    wander: [Wander; 2],
    smooth: [Smoothed; 10],
    filters_due: usize,
    primed: bool,
    /// Each control's position in the effect's parameters (None: the effect hasn't it).
    positions: [Option<usize>; 10],
}

impl Echo {
    fn new(info: &'static PluginInfo, tempo: bool) -> Self {
        Self {
            info,
            tempo,
            sample_rate: 48_000.0,
            stereo: Stereo::default(),
            lines: Default::default(),
            ducker: Follower::default(),
            wander: [Wander::new(17), Wander::new(4242)],
            smooth: Default::default(),
            filters_due: 0,
            primed: false,
            positions: std::array::from_fn(|k| info.params.iter().position(|p| ORDER[k].contains(&p.id))),
        }
    }

    pub fn tempo() -> Self {
        Self::new(&TEMPO_INFO, true)
    }

    pub fn slapback() -> Self {
        Self::new(&SLAPBACK_INFO, false)
    }

    fn set_filters(&mut self, low_cut: f32, high_cut: f32) {
        let sr = self.sample_rate;
        for line in self.lines.iter_mut() {
            line.low_cut.set(SvfMode::HighPass, low_cut, 0.707, 0.0, sr);
            line.high_cut.set(SvfMode::LowPass, high_cut, 0.707, 0.0, sr);
        }
    }

    fn run(&mut self, left: &mut [f32], right: &mut [f32], values: &[f32; 10]) {
        let sr = self.sample_rate;
        let delay = delay_seconds(self.tempo, values) * sr;
        let spread = values[SPREAD] * 0.001 * sr;
        let mode = values[MODE] as usize;
        let fade_step = 1.0 / (CROSSFADE_SECONDS * sr);
        let wobble_step = 0.7 / sr;
        if !self.primed {
            // The first block starts at the right time instead of fading to it.
            self.lines[0].current = delay;
            self.lines[1].current = delay + if mode == 0 { spread } else { 0.0 };
            self.primed = true;
        }
        let targets = [delay, delay + if mode == 0 { spread } else { 0.0 }];
        for i in 0..left.len() {
            if self.filters_due == 0 {
                if [LOW_CUT, HIGH_CUT].iter().any(|&p| !self.smooth[p].settled(values[p])) {
                    let low_cut = self.smooth[LOW_CUT].next_steps(values[LOW_CUT], CONTROL_STEP);
                    let high_cut = self.smooth[HIGH_CUT].next_steps(values[HIGH_CUT], CONTROL_STEP);
                    self.set_filters(low_cut, high_cut);
                }
                self.filters_due = CONTROL_STEP;
            }
            self.filters_due -= 1;

            let feedback = self.smooth[FEEDBACK].next(values[FEEDBACK]) * 0.01;
            let duck = self.smooth[DUCK].next(values[DUCK]) * 0.01;
            let wobble_depth = self.smooth[WOBBLE].next(values[WOBBLE]) * 0.01 * WOBBLE_DEPTH * sr;
            let mix = self.smooth[MIX].next(values[MIX]) * 0.01;

            let (dry_l, dry_r) = (left[i], right[i]);
            let w0 = self.wander[0].next(wobble_step) * wobble_depth;
            let w1 = self.wander[1].next(wobble_step) * wobble_depth;
            let out_l = self.lines[0].read(targets[0], fade_step, w0);
            let out_r = self.lines[1].read(targets[1], fade_step, w1);
            match mode {
                1 => {
                    // Ping-pong: the input goes left, each repeat crosses to the other side.
                    self.lines[0].write(0.5 * (dry_l + dry_r) + feedback * out_r);
                    self.lines[1].write(feedback * out_l);
                }
                2 => {
                    let mono = 0.5 * (dry_l + dry_r);
                    self.lines[0].write(mono + feedback * out_l);
                    self.lines[1].write(mono + feedback * out_r);
                }
                _ => {
                    self.lines[0].write(dry_l + feedback * out_l);
                    self.lines[1].write(dry_r + feedback * out_r);
                }
            }

            // Ducking: from -40 dBFS of input up to -15 dBFS, the repeats dip by up to `duck`.
            let level = to_db(self.ducker.process(dry_l.abs().max(dry_r.abs())));
            let t = ((level + 40.0) / 25.0).clamp(0.0, 1.0);
            let duck_gain = 1.0 - duck * t * t * (3.0 - 2.0 * t);
            let (wet_l, wet_r) = if mode == 2 {
                let m = 0.5 * (out_l + out_r);
                (m, m)
            } else {
                widen(out_l, out_r, 1.0)
            };
            left[i] = blend(dry_l, wet_l * duck_gain, mix);
            right[i] = blend(dry_r, wet_r * duck_gain, mix);
        }
    }
}

impl Plugin for Echo {
    fn info(&self) -> &'static PluginInfo {
        self.info
    }

    fn prepare(&mut self, sample_rate: f32, max_block: usize, _channels: usize) {
        self.sample_rate = sample_rate;
        self.stereo.prepare(max_block);
        let capacity = ((MAX_SECONDS + 0.03 + WOBBLE_DEPTH) * sample_rate) as usize;
        self.lines = [Line { buffer: DelayLine::new(capacity), ..Default::default() }, Line { buffer: DelayLine::new(capacity), ..Default::default() }];
        self.ducker.set(0.005, 0.25, sample_rate);
        for smoother in self.smooth.iter_mut() {
            smoother.prepare_with(sample_rate, 0.02);
            smoother.unprime();
        }
        let default = |k: usize| self.positions[k].map_or(0.0, |i| self.info.params[i].default);
        self.set_filters(default(LOW_CUT), default(HIGH_CUT));
        self.filters_due = 0;
        self.primed = false;
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        let values: [f32; 10] = std::array::from_fn(|k| self.positions[k].map_or(0.0, |i| params.get(i)));
        let mut stereo = std::mem::take(&mut self.stereo);
        stereo.run(audio, |left, right| self.run(left, right, &values));
        self.stereo = stereo;
    }

    fn reset(&mut self) {
        for line in self.lines.iter_mut() {
            line.buffer.clear();
            line.low_cut.reset();
            line.high_cut.reset();
            line.fade = 0.0;
        }
        self.ducker.value = 0.0;
        self.primed = false;
    }
}
