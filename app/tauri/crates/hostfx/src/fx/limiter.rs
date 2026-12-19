//! Lookahead limiter: the gain each sample needs is held for the lookahead time and smoothed by
//! a box filter of the same length, so the gain is already down when the peak arrives and never
//! overshoots — no clipping, no distortion from a fast attack (Geraint Luff's limiter design,
//! Signalsmith Audio, 2022; written from the article). Peaks between samples are estimated by
//! 4× interpolation ("true peak", as in ITU-R BS.1770) so the mixer's converters don't clip.

use crate::dsp::envelope::{coefficient, BoxFilter, SlidingMin};
use crate::dsp::{db, DelayLine};
use crate::plugin::{AudioBlock, ParamInfo, Params, Plugin, PluginInfo, Preset, Smoothed};

const CEILING: usize = 0;
const DRIVE: usize = 1;
const RELEASE: usize = 2;
const TRUE_PEAK: usize = 3;
const REDUCTION: usize = 4;

const LOOKAHEAD_SECONDS: f32 = 0.0015;
/// The interpolator looks this many samples ahead of the point it estimates.
const INTERPOLATOR_DELAY: usize = 8;
const TAPS: usize = 2 * INTERPOLATOR_DELAY;
const MAX_CHANNELS: usize = 8;

static PARAMS: [ParamInfo; 5] = [
    ParamInfo::new("ceiling", "Ceiling", -12.0, 0.0, -1.0, "dBFS").help("The level nothing passes, in dBFS."),
    ParamInfo::new("drive", "Drive", 0.0, 18.0, 0.0, "dB").help("Gain into the limiter: more drive is louder and more limited."),
    ParamInfo::new("release", "Release", 10.0, 1000.0, 100.0, "ms").help("How fast it recovers: shorter is louder but can pump; 100-300 ms is transparent."),
    ParamInfo::choice("truePeak", "True peak", 1, &["Off", "On"]).help("On: also catches peaks between samples, needed before converters and stream codecs."),
    ParamInfo::meter("reduction", "Reduction", 0.0, 24.0, "dB").help("Gain reduction right now, in dB."),
];

static PRESETS: [Preset; 4] = [
    Preset { name: "Safety", description: "Catches only the odd peak on the main mix or a stream feed", values: &[("ceiling", -1.0), ("drive", 0.0), ("release", 100.0)] },
    Preset { name: "Stream loud", description: "A louder, steady livestream or recording feed", values: &[("ceiling", -1.0), ("drive", 6.0), ("release", 60.0)] },
    Preset { name: "In-ear protect", description: "Keeps in-ear monitor mixes from sudden jumps", values: &[("ceiling", -6.0), ("drive", 0.0), ("release", 150.0)] },
    Preset { name: "Transparent", description: "Slow release, for acoustic sets", values: &[("ceiling", -1.0), ("drive", 2.0), ("release", 300.0)] },
];

pub static INFO: PluginInfo = PluginInfo {
    id: "limiter",
    name: "Limiter",
    category: "dynamics",
    description: "Lookahead true-peak limiter: a hard ceiling for the main mix, a stream feed or in-ear mixes.",
    tags: &["main mix", "livestream", "stream", "recording feed", "in-ear monitors", "ear protection", "broadcast", "loudness", "safety"],
    notes: "A hard ceiling that nothing passes, peaks between samples included (true peak). Insert it last: on the main mix feeding a stream or recording, on in-ear mixes to protect ears from sudden jumps, or on a broadcast feed. Safety (-1 dB ceiling, no drive) only catches accidents; Stream loud adds drive for a denser, louder stream; In-ear protect sets a -6 dB ceiling. It adds 1.7 ms of latency: fine on mains and streams, not on one drum mic. If it shows reduction all the time, turn the source down instead.",
    source: "Church Hub's own Rust, written from Signalsmith's limiter article (hold and box filter).",
    params: &PARAMS,
    presets: &PRESETS,
};

/// Windowed-sinc taps estimating the signal at 1/4, 2/4 and 3/4 of the way between
/// `history[D - 1]` and `history[D]` (oldest first, D the interpolator's delay).
fn interpolator() -> [[f32; TAPS]; 3] {
    std::array::from_fn(|phase| {
        let t = (phase + 1) as f32 * 0.25;
        let mut taps: [f32; TAPS] = std::array::from_fn(|j| {
            let x = j as f32 - (INTERPOLATOR_DELAY - 1) as f32 - t;
            let sinc = if x == 0.0 { 1.0 } else { (std::f32::consts::PI * x).sin() / (std::f32::consts::PI * x) };
            let window = 0.5 + 0.5 * (std::f32::consts::PI * x / (INTERPOLATOR_DELAY as f32 + 0.5)).cos();
            sinc * window
        });
        let sum: f32 = taps.iter().sum();
        taps.iter_mut().for_each(|c| *c /= sum);
        taps
    })
}

#[derive(Default)]
pub struct Limiter {
    sample_rate: f32,
    lookahead: usize,
    delays: Vec<DelayLine>,
    history: [[f32; TAPS]; MAX_CHANNELS],
    interpolator: [[f32; TAPS]; 3],
    hold: SlidingMin,
    smooth: BoxFilter,
    released: f32,
    ceiling: Smoothed,
    drive: Smoothed,
}

impl Plugin for Limiter {
    fn info(&self) -> &'static PluginInfo {
        &INFO
    }

    fn prepare(&mut self, sample_rate: f32, _max_block: usize, channels: usize) {
        self.sample_rate = sample_rate;
        self.lookahead = (LOOKAHEAD_SECONDS * sample_rate).round() as usize;
        let delay = self.latency() as usize;
        self.delays = (0..channels.clamp(1, MAX_CHANNELS)).map(|_| DelayLine::new(delay + 1)).collect();
        self.history = [[0.0; TAPS]; MAX_CHANNELS];
        self.interpolator = interpolator();
        self.hold = SlidingMin::new(self.lookahead + 1);
        self.smooth = BoxFilter::new(self.lookahead, 1.0);
        self.released = 1.0;
        for s in [&mut self.ceiling, &mut self.drive] {
            s.prepare(sample_rate);
            s.unprime();
        }
    }

    fn latency(&self) -> u32 {
        (self.lookahead + INTERPOLATOR_DELAY) as u32
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        let (ceiling, drive) = (db(params.get(CEILING)), db(params.get(DRIVE)));
        let release = coefficient(params.get(RELEASE) * 0.001, self.sample_rate);
        let true_peak = params.choice(TRUE_PEAK) == 1;
        let delay = self.latency() as usize;
        let channels = audio.channels().min(self.delays.len());
        let mut deepest = 1.0f32;
        for i in 0..audio.frames() {
            let drive = self.drive.next(drive);
            let ceiling = self.ceiling.next(ceiling);
            let mut peak = 0.0f32;
            for c in 0..channels {
                let x = audio.channel(c)[i] * drive;
                let history = &mut self.history[c];
                history.copy_within(1.., 0);
                history[TAPS - 1] = x;
                // This sample is INTERPOLATOR_DELAY behind the newest.
                peak = peak.max(history[INTERPOLATOR_DELAY - 1].abs());
                if true_peak {
                    for taps in &self.interpolator {
                        let between: f32 = taps.iter().zip(history.iter()).map(|(t, h)| t * h).sum();
                        peak = peak.max(between.abs());
                    }
                }
                self.delays[c].write(x);
            }
            let needed = if peak > ceiling { ceiling / peak } else { 1.0 };
            let held = self.hold.process(needed);
            self.released = if held < self.released { held } else { held + (self.released - held) * release };
            let gain = self.smooth.process(self.released);
            deepest = deepest.min(gain);
            for c in 0..channels {
                let delayed = self.delays[c].read(delay + 1);
                audio.channel_mut(c)[i] = (delayed * gain).clamp(-ceiling, ceiling);
            }
        }
        params.report(REDUCTION, -crate::dsp::to_db(deepest));
    }

    fn reset(&mut self) {
        self.delays.iter_mut().for_each(DelayLine::clear);
        self.history = [[0.0; TAPS]; MAX_CHANNELS];
        self.hold.reset();
        self.smooth.reset(1.0);
        self.released = 1.0;
    }
}
