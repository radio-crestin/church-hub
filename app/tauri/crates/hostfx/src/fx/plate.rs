//! Vocal plate: Jon Dattorro's plate reverb ("Effect Design, Part 1: Reverberator and Other
//! Filters", JAES 45(9), 1997), the classic figure-of-eight tank after Griesinger's design, with a
//! low cut before the tank so a live vocal's plate doesn't muddy the mix. Written from the paper.

use super::{blend, widen, Stereo, CONTROL_STEP};
use crate::dsp::delay::Allpass;
use crate::dsp::random::Lfo;
use crate::dsp::{decay_gain, DelayLine, OnePole, Svf, SvfMode};
use crate::plugin::{AudioBlock, ParamInfo, Params, Plugin, PluginInfo, Preset, Smoothed};

/// The paper's sample rate: every length below is scaled from it.
const PAPER_RATE: f32 = 29_761.0;
const MAX_PREDELAY: f32 = 0.25;

const PREDELAY: usize = 0;
const DECAY: usize = 1;
const DAMPING: usize = 2;
const LOW_CUT: usize = 3;
const HIGH_CUT: usize = 4;
const MODULATION: usize = 5;
const WIDTH: usize = 6;
const MIX: usize = 7;

static PARAMS: [ParamInfo; 8] = [
    ParamInfo::new("predelay", "Pre-delay", 0.0, 250.0, 20.0, "ms").help("Time before the reverb starts: 20-40 ms separates the words from the tail; longer for fast, wordy songs."),
    ParamInfo::new("decay", "Decay", 0.3, 8.0, 1.8, "s").help("Reverb time (RT60): 1-1.5 s fast songs, 1.8-2.5 s ballads; shorter in live rooms."),
    ParamInfo::new("damping", "Damping", 1000.0, 16000.0, 7000.0, "Hz").help("How fast the highs die in the tail: lower is darker and sits further back."),
    ParamInfo::new("lowCut", "Low cut", 20.0, 600.0, 200.0, "Hz").help("Removes lows before the reverb: 200-300 Hz keeps vocals and snare from muddying the mix."),
    ParamInfo::new("highCut", "High cut", 2000.0, 20000.0, 10000.0, "Hz").help("Rolls off the top going in: lower it to keep sibilance and cymbal wash out of the tail."),
    ParamInfo::new("modulation", "Modulation", 0.0, 100.0, 50.0, "%").help("Slow movement in the tail that avoids metallic ringing; lower for a more static plate."),
    ParamInfo::new("width", "Width", 0.0, 100.0, 100.0, "%").help("Stereo width of the tail: 0 mono, 100 full."),
    ParamInfo::new("mix", "Mix", 0.0, 100.0, 100.0, "%").help("Wet/dry: keep 100% on a send; lower only as an insert."),
];

static PRESETS: [Preset; 5] = [
    Preset { name: "Lead vocal", description: "Smooth plate behind a lead singer, clear of the words", values: &[("predelay", 25.0), ("decay", 1.8), ("damping", 7000.0), ("lowCut", 220.0)] },
    Preset { name: "Ballad", description: "Longer, darker plate for a lead vocal on slow songs", values: &[("predelay", 40.0), ("decay", 2.8), ("damping", 5500.0), ("lowCut", 200.0)] },
    Preset { name: "Up-tempo", description: "Short bright plate that stays out of the way of fast songs", values: &[("predelay", 15.0), ("decay", 1.1), ("damping", 9000.0), ("lowCut", 280.0)] },
    Preset { name: "Backing vocals", description: "Darker, wider plate that sits behind the lead", values: &[("predelay", 10.0), ("decay", 1.5), ("damping", 5000.0), ("lowCut", 300.0), ("width", 100.0)] },
    Preset { name: "Snare plate", description: "Classic bright plate on the snare", values: &[("predelay", 0.0), ("decay", 1.3), ("damping", 9000.0), ("lowCut", 150.0), ("highCut", 14000.0)] },
];

pub static INFO: PluginInfo = PluginInfo {
    id: "plate",
    name: "Vocal Plate",
    category: "reverb",
    description: "Dattorro plate reverb: dense, smooth and bright, the classic vocal and snare plate.",
    tags: &["lead vocal", "vocal reverb", "backing vocals", "ballad", "worship", "snare", "acoustic guitar"],
    notes: "The first choice for a lead vocal reverb: dense and smooth with no room slap, so the words stay clear. Feed it from a post-fader send; start with Lead vocal (1.8 s, 25 ms pre-delay) and bring the return up until you just miss it when it's muted. A longer pre-delay (40-80 ms) keeps a fast, wordy vocal intelligible; a higher low cut (250-350 Hz) keeps the mix clean in boomy rooms. Ballad for slow songs, Up-tempo for fast ones, Snare plate on its own send for the snare. In a reverberant hall or church use less, or shorter: the room adds its own. Only a touch on speech.",
    source: "Church Hub's own Rust, written from Dattorro, 'Effect Design Part 1', JAES 1997.",
    params: &PARAMS,
    presets: &PRESETS,
};

#[derive(Default)]
struct Half {
    modulated: Allpass,
    first: DelayLine,
    damping: OnePole,
    diffuser: Allpass,
    second: DelayLine,
    first_len: usize,
    second_len: usize,
}

impl Half {
    fn new(scale: f32, lengths: [f32; 4], excursion: usize) -> Self {
        let s = |n: f32| (n * scale).round() as usize;
        Self {
            modulated: Allpass::new(s(lengths[0]), excursion + 2),
            first: DelayLine::new(s(lengths[1])),
            damping: OnePole::default(),
            diffuser: Allpass::new(s(lengths[2]), 0),
            second: DelayLine::new(s(lengths[3])),
            first_len: s(lengths[1]),
            second_len: s(lengths[3]),
        }
    }

    /// One sample through the half-tank; its output is read from `second` next time.
    #[inline]
    fn process(&mut self, input: f32, decay: f32, diffusion: f32, offset: f32) -> f32 {
        let a = self.modulated.process_modulated(input, -0.7, offset);
        let b = self.first.read(self.first_len);
        self.first.write(a);
        let c = self.damping.low_pass(b) * decay;
        let e = self.diffuser.process(c, diffusion);
        let out = self.second.read(self.second_len);
        self.second.write(e);
        out
    }

    fn clear(&mut self) {
        self.modulated.clear();
        self.first.clear();
        self.damping.reset();
        self.diffuser.clear();
        self.second.clear();
    }
}

#[derive(Default)]
pub struct Plate {
    sample_rate: f32,
    scale: f32,
    stereo: Stereo,
    predelay: DelayLine,
    low_cut: Svf,
    high_cut: OnePole,
    input: [Allpass; 4],
    left: Half,
    right: Half,
    lfo: Lfo,
    excursion: f32,
    /// Output taps, scaled: [left, right] × 7.
    taps: [[usize; 7]; 2],
    smooth: [Smoothed; 8],
    filters_due: usize,
}

impl Plate {
    fn run(&mut self, left: &mut [f32], right: &mut [f32], targets: &[f32; 8]) {
        let sr = self.sample_rate;
        // A multiply every ~0.18 s of travel round the tank, two per half.
        let decay_target = decay_gain(5400.0 * self.scale, targets[DECAY], sr).min(0.9995);
        let lfo_step = Lfo::step(std::f32::consts::TAU / sr);
        let gains = [0.75, 0.75, 0.625, 0.625];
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
            let decay = self.smooth[DECAY].next(decay_target);
            let depth = self.smooth[MODULATION].next(targets[MODULATION]) * 0.01 * self.excursion;
            let width = self.smooth[WIDTH].next(targets[WIDTH]) * 0.01;
            let mix = self.smooth[MIX].next(targets[MIX]) * 0.01;
            let diffusion = (decay + 0.15).clamp(0.25, 0.5);

            let (dry_l, dry_r) = (left[i], right[i]);
            self.predelay.write(0.5 * (dry_l + dry_r));
            let mut x = self.predelay.read_cubic(predelay + 2.0);
            x = self.high_cut.low_pass(self.low_cut.process(x));
            for (allpass, &gain) in self.input.iter_mut().zip(&gains) {
                x = allpass.process(x, gain);
            }

            let (sin, cos) = self.lfo.next(lfo_step);
            let into_left = x + decay * self.right.second.read(self.right.second_len);
            let into_right = x + decay * self.left.second.read(self.left.second_len);
            self.left.process(into_left, decay, diffusion, depth * sin);
            self.right.process(into_right, decay, diffusion, depth * cos);

            let (l, r) = (&self.left, &self.right);
            let [tl, tr] = &self.taps;
            let wet_l = r.first.read(tl[0]) + r.first.read(tl[1]) - r.diffuser.tap(tl[2]) + r.second.read(tl[3])
                - l.first.read(tl[4])
                - l.diffuser.tap(tl[5])
                - l.second.read(tl[6]);
            let wet_r = l.first.read(tr[0]) + l.first.read(tr[1]) - l.diffuser.tap(tr[2]) + l.second.read(tr[3])
                - r.first.read(tr[4])
                - r.diffuser.tap(tr[5])
                - r.second.read(tr[6]);
            let (wet_l, wet_r) = widen(0.6 * wet_l, 0.6 * wet_r, width);
            left[i] = blend(dry_l, wet_l, mix);
            right[i] = blend(dry_r, wet_r, mix);
        }
    }

    fn set_filters(&mut self, damping: f32, low_cut: f32, high_cut: f32) {
        let sr = self.sample_rate;
        self.left.damping.set(damping, sr);
        self.right.damping.set(damping, sr);
        self.low_cut.set(SvfMode::HighPass, low_cut, 0.707, 0.0, sr);
        self.high_cut.set(high_cut, sr);
    }
}

impl Plugin for Plate {
    fn info(&self) -> &'static PluginInfo {
        &INFO
    }

    fn prepare(&mut self, sample_rate: f32, max_block: usize, _channels: usize) {
        self.sample_rate = sample_rate;
        self.scale = sample_rate / PAPER_RATE;
        let s = |n: f32| (n * sample_rate / PAPER_RATE).round() as usize;
        self.stereo.prepare(max_block);
        self.predelay = DelayLine::new((MAX_PREDELAY * sample_rate) as usize + 4);
        self.input = [Allpass::new(s(142.0), 0), Allpass::new(s(107.0), 0), Allpass::new(s(379.0), 0), Allpass::new(s(277.0), 0)];
        self.excursion = 16.0 * self.scale;
        let excursion = self.excursion.ceil() as usize;
        self.left = Half::new(self.scale, [672.0, 4453.0, 1800.0, 3720.0], excursion);
        self.right = Half::new(self.scale, [908.0, 4217.0, 2656.0, 3163.0], excursion);
        self.taps = [
            [266, 2974, 1913, 1996, 1990, 187, 1066].map(|n| s(n as f32).max(1)),
            [353, 3627, 1228, 2673, 2111, 335, 121].map(|n| s(n as f32).max(1)),
        ];
        self.lfo = Lfo::default();
        for (i, smoother) in self.smooth.iter_mut().enumerate() {
            smoother.prepare_with(sample_rate, if i == PREDELAY { 0.08 } else { 0.02 });
            smoother.unprime();
        }
        self.set_filters(PARAMS[DAMPING].default, PARAMS[LOW_CUT].default, PARAMS[HIGH_CUT].default);
        self.filters_due = 0;
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        let targets: [f32; 8] = std::array::from_fn(|i| params.get(i));
        let mut stereo = std::mem::take(&mut self.stereo);
        stereo.run(audio, |left, right| self.run(left, right, &targets));
        self.stereo = stereo;
    }

    fn reset(&mut self) {
        self.predelay.clear();
        self.low_cut.reset();
        self.high_cut.reset();
        self.input.iter_mut().for_each(Allpass::clear);
        self.left.clear();
        self.right.clear();
    }
}

