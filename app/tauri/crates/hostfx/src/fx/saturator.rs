//! Tape and console saturation, run at 4× the sample rate so the harmonics it adds don't fold
//! back as aliasing, and through first-order antiderivative anti-aliasing (Parker, Zavalishin &
//! Le Bivic, "Reducing the Aliasing of Nonlinear Waveshaping Using Continuous-Time Convolution",
//! DAFx 2016) for what is left above the 4× band. Tape: pre-emphasis, an asymmetric tanh (even and odd harmonics, softer highs
//! as they saturate first), de-emphasis, the head bump and the high-frequency loss of 15 ips tape.
//! Console: a cubic soft clip (odd harmonics, no DC) like a summing amp pushed. Small signals pass
//! at unity whatever the drive (the curve is normalised by it), so drive changes colour, not level.

use super::{blend, CONTROL_STEP};
use crate::dsp::oversample::Oversampler4;
use crate::dsp::{db, DcBlocker, DelayLine, Svf, SvfMode};
use crate::plugin::{AudioBlock, ParamInfo, Params, Plugin, PluginInfo, Preset, Smoothed};

const MODE: usize = 0;
const DRIVE: usize = 1;
const WARMTH: usize = 2;
const OUTPUT: usize = 3;
const MIX: usize = 4;

const MAX_CHANNELS: usize = 8;
/// Tape's bias: how asymmetric the curve is (even harmonics).
const BIAS: f32 = 0.18;
const EMPHASIS_DB: f32 = 6.0;

static PARAMS: [ParamInfo; 5] = [
    ParamInfo::choice("mode", "Mode", 0, &["Tape", "Console"]).help("Tape: warm, asymmetric, softer highs; Console: brighter, odd harmonics."),
    ParamInfo::new("drive", "Drive", 0.0, 24.0, 6.0, "dB").help("How hard it is pushed: 3-6 dB is subtle, 10 dB and up is obvious."),
    ParamInfo::new("warmth", "Warmth", 0.0, 100.0, 40.0, "%").help("Tape head bump and high-frequency loss: more is warmer and darker."),
    ParamInfo::new("output", "Output", -12.0, 12.0, 0.0, "dB").help("Level after the effect."),
    ParamInfo::new("mix", "Mix", 0.0, 100.0, 100.0, "%").help("Blend with the dry signal (parallel saturation)."),
];

static PRESETS: [Preset; 5] = [
    Preset { name: "Tape glue", description: "A little tape on the main mix or a bus", values: &[("mode", 0.0), ("drive", 4.0), ("warmth", 35.0)] },
    Preset { name: "Warm vocal", description: "Rounds off a harsh or thin voice", values: &[("mode", 0.0), ("drive", 8.0), ("warmth", 50.0), ("mix", 70.0)] },
    Preset { name: "Hot drums", description: "Tape compression and weight on the drum bus", values: &[("mode", 0.0), ("drive", 14.0), ("warmth", 60.0), ("output", -3.0), ("mix", 60.0)] },
    Preset { name: "Console bus", description: "Analog console summing colour", values: &[("mode", 1.0), ("drive", 6.0), ("warmth", 20.0)] },
    Preset { name: "Bass grit", description: "Harmonics so a bass reads on small speakers", values: &[("mode", 1.0), ("drive", 16.0), ("warmth", 30.0), ("output", -4.0), ("mix", 50.0)] },
];

pub static INFO: PluginInfo = PluginInfo {
    id: "saturator",
    name: "Tape / Console",
    category: "color",
    description: "4× oversampled tape or console saturation: warmth, weight and glue without harsh aliasing.",
    tags: &["drum bus", "mix bus", "bass", "lead vocal", "warmth", "tape", "console", "analog", "glue", "harmonics", "thin sound"],
    notes: "Analog colour: Tape (asymmetric, even and odd harmonics, rounded highs, a little low-end bump) or Console (odd harmonics, like a pushed summing amp). Tape glue on the mix or a bus for subtle warmth; Warm vocal to round off a thin or harsh voice at 50-70% mix; Hot drums for weight and soft compression on the drum bus; Bass grit so a bass reads on small speakers. Drive changes the colour, not the level. 4x oversampling keeps even heavy drive free of aliasing. It adds 0.9 ms of latency: fine on buses and a vocal, not on one mic of a multi-mic source.",
    source: "Church Hub's own Rust, written from Parker et al., DAFx 2016 (ADAA), with 4x oversampling.",
    params: &PARAMS,
    presets: &PRESETS,
};

#[inline]
fn tape(x: f32) -> f32 {
    (x + BIAS).tanh() - BIAS.tanh()
}

/// ln(cosh(x)), without overflow.
#[inline]
fn log_cosh(x: f32) -> f32 {
    let a = x.abs();
    a + (-2.0 * a).exp().ln_1p() - std::f32::consts::LN_2
}

/// The antiderivative of `tape`.
#[inline]
fn tape_integral(x: f32) -> f32 {
    log_cosh(x + BIAS) - BIAS.tanh() * x
}

/// The slope of `tape` at 0, to normalise it to unity for small signals.
fn tape_slope() -> f32 {
    1.0 - BIAS.tanh().powi(2)
}

/// x − 4x³/27 up to ±1.5, where it reaches ±1 with zero slope, then flat.
#[inline]
fn console(x: f32) -> f32 {
    let x = x.clamp(-1.5, 1.5);
    x - (4.0 / 27.0) * x * x * x
}

/// The antiderivative of `console`.
#[inline]
fn console_integral(x: f32) -> f32 {
    let a = x.abs();
    if a <= 1.5 {
        0.5 * x * x - x * x * x * x / 27.0
    } else {
        0.9375 + (a - 1.5)
    }
}

/// First-order ADAA: the average of `f` between the previous input and this one, from its
/// antiderivative `integral` (`f` itself at the midpoint when they're too close to divide).
#[inline]
fn antialiased(x: f32, previous: &mut f32, f: fn(f32) -> f32, integral: fn(f32) -> f32) -> f32 {
    let dx = x - *previous;
    let y = if dx.abs() < 1e-4 { f(0.5 * (x + *previous)) } else { (integral(x) - integral(*previous)) / dx };
    *previous = x;
    y
}

#[derive(Default)]
struct Channel {
    oversampler: Oversampler4,
    dry: DelayLine,
    pre: Svf,
    post: Svf,
    bump: Svf,
    air: Svf,
    dc: DcBlocker,
    /// The last input to the curve, at 4×, for ADAA.
    previous: f32,
}

#[derive(Default)]
pub struct Saturator {
    sample_rate: f32,
    channels: Vec<Channel>,
    drive: Smoothed,
    output: Smoothed,
    mix: Smoothed,
    warmth: Smoothed,
    filters_due: usize,
}

impl Saturator {
    fn set_tone(&mut self, warmth: f32) {
        let sr = self.sample_rate;
        for ch in self.channels.iter_mut() {
            ch.pre.set(SvfMode::HighShelf, 3000.0, 0.5, EMPHASIS_DB, sr);
            ch.post.set(SvfMode::HighShelf, 3000.0, 0.5, -EMPHASIS_DB, sr);
            ch.bump.set(SvfMode::Bell, 75.0, 0.9, 2.5 * warmth, sr);
            ch.air.set(SvfMode::LowPass, 20000.0 - 8000.0 * warmth, 0.6, 0.0, sr);
        }
    }
}

impl Plugin for Saturator {
    fn info(&self) -> &'static PluginInfo {
        &INFO
    }

    fn prepare(&mut self, sample_rate: f32, _max_block: usize, channels: usize) {
        self.sample_rate = sample_rate;
        self.channels = (0..channels.clamp(1, MAX_CHANNELS))
            .map(|_| Channel { dry: DelayLine::new(Oversampler4::LATENCY + 2), dc: DcBlocker::new(sample_rate), ..Default::default() })
            .collect();
        for s in [&mut self.drive, &mut self.output, &mut self.mix, &mut self.warmth] {
            s.prepare(sample_rate);
            s.unprime();
        }
        self.set_tone(PARAMS[WARMTH].default * 0.01);
        self.filters_due = 0;
    }

    fn latency(&self) -> u32 {
        Oversampler4::LATENCY as u32
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        let is_tape = params.choice(MODE) == 0;
        let (drive, output, mix, warmth) = (params.get(DRIVE), params.get(OUTPUT), params.get(MIX) * 0.01, params.get(WARMTH) * 0.01);
        let slope = tape_slope();
        let channels = audio.channels().min(self.channels.len());
        for i in 0..audio.frames() {
            if self.filters_due == 0 {
                if !self.warmth.settled(warmth) {
                    let w = self.warmth.next_steps(warmth, CONTROL_STEP);
                    self.set_tone(w);
                }
                self.filters_due = CONTROL_STEP;
            }
            self.filters_due -= 1;
            let gain = db(self.drive.next(drive));
            let out = db(self.output.next(output));
            let mix = self.mix.next(mix);
            for c in 0..channels {
                let ch = &mut self.channels[c];
                let x = audio.channel(c)[i];
                let dry = ch.dry.read(Oversampler4::LATENCY);
                ch.dry.write(x);
                let previous = &mut ch.previous;
                let wet = if is_tape {
                    let pushed = ch.pre.process(x);
                    let saturated = ch.oversampler.process(pushed, |v| antialiased(v * gain, previous, tape, tape_integral) / (gain * slope));
                    let y = ch.post.process(ch.dc.process(saturated));
                    ch.air.process(ch.bump.process(y))
                } else {
                    let saturated = ch.oversampler.process(x, |v| antialiased(v * gain, previous, console, console_integral) / gain);
                    ch.air.process(ch.bump.process(saturated))
                };
                audio.channel_mut(c)[i] = blend(dry, wet * out, mix);
            }
        }
    }

    fn reset(&mut self) {
        for ch in self.channels.iter_mut() {
            ch.oversampler.reset();
            ch.dry.clear();
            ch.pre.reset();
            ch.post.reset();
            ch.bump.reset();
            ch.air.reset();
            ch.dc.reset();
            ch.previous = 0.0;
        }
    }
}
