//! Clean bus compressor: feed-forward, stereo-linked, a soft-knee gain computer and a smooth
//! decoupled peak detector in the log domain (Giannoulis, Massberg & Reiss, "Digital Dynamic
//! Range Compressor Design — A Tutorial and Analysis", JAES 60(6), 2012), with an SSL-style
//! release choice including Auto (program-dependent), a sidechain high-pass and parallel mix.
//! The gain moves no faster than its attack, so it needs no oversampling.

use super::blend;
use crate::dsp::envelope::coefficient;
use crate::dsp::{db, to_db, Svf, SvfMode};
use crate::plugin::{AudioBlock, ParamInfo, Params, Plugin, PluginInfo, Preset, Smoothed};

const THRESHOLD: usize = 0;
const RATIO: usize = 1;
const ATTACK: usize = 2;
const RELEASE: usize = 3;
const KNEE: usize = 4;
const SIDECHAIN_HP: usize = 5;
const MAKEUP: usize = 6;
const MIX: usize = 7;
const REDUCTION: usize = 8;

const RELEASES: [&str; 5] = ["100 ms", "300 ms", "600 ms", "1.2 s", "Auto"];
const RELEASE_SECONDS: [f32; 4] = [0.1, 0.3, 0.6, 1.2];

static PARAMS: [ParamInfo; 9] = [
    ParamInfo::new("threshold", "Threshold", -40.0, 0.0, -18.0, "dB").help("Level where compression starts: lower means more reduction."),
    ParamInfo::new("ratio", "Ratio", 1.0, 10.0, 2.0, ":1").help("How hard it compresses above the threshold: 2:1 glue, 4:1 drums, 10:1 squash."),
    ParamInfo::new("attack", "Attack", 0.1, 30.0, 10.0, "ms").help("Time to clamp down: slower lets transients through for punch."),
    ParamInfo::choice("release", "Release", 4, &RELEASES).help("Time to let go; Auto adapts to the material (best on a mix)."),
    ParamInfo::new("knee", "Knee", 0.0, 12.0, 6.0, "dB").help("Softness of the onset: wider is gentler."),
    ParamInfo::new("sidechainHp", "Sidechain HP", 20.0, 300.0, 90.0, "Hz").help("Ignores lows when detecting, so kick and bass don't pump the bus."),
    ParamInfo::new("makeup", "Makeup", 0.0, 24.0, 0.0, "dB").help("Gain after compression, to match the bypassed level."),
    ParamInfo::new("mix", "Mix", 0.0, 100.0, 100.0, "%").help("Parallel blend: below 100% mixes in the uncompressed signal."),
    ParamInfo::meter("reduction", "Reduction", 0.0, 24.0, "dB").help("Gain reduction right now, in dB."),
];

static PRESETS: [Preset; 5] = [
    Preset { name: "Mix glue", description: "2:1, slow attack, auto release: 1-3 dB on the main mix", values: &[("threshold", -16.0), ("ratio", 2.0), ("attack", 30.0), ("release", 4.0)] },
    Preset { name: "Drum bus", description: "4:1, punchy attack that lets the hits through, fast release", values: &[("threshold", -20.0), ("ratio", 4.0), ("attack", 10.0), ("release", 0.0), ("sidechainHp", 60.0), ("makeup", 3.0)] },
    Preset { name: "Parallel drums", description: "Heavy squash blended under the dry kit", values: &[("threshold", -30.0), ("ratio", 10.0), ("attack", 1.0), ("release", 0.0), ("makeup", 10.0), ("mix", 35.0)] },
    Preset { name: "Vocal bus", description: "Gentle control of a group of singers", values: &[("threshold", -20.0), ("ratio", 3.0), ("attack", 3.0), ("release", 4.0), ("sidechainHp", 150.0), ("makeup", 2.0)] },
    Preset { name: "Band bus", description: "Keeps guitars and keys steady under the vocals", values: &[("threshold", -18.0), ("ratio", 2.5), ("attack", 10.0), ("release", 1.0), ("sidechainHp", 120.0)] },
];

pub static INFO: PluginInfo = PluginInfo {
    id: "bus-comp",
    name: "Bus Compressor",
    category: "dynamics",
    description: "Clean stereo-linked bus compressor (SSL-style controls): glue for the mix, drums or vocal groups.",
    tags: &["drum bus", "mix bus", "main mix", "vocal group", "backing vocals", "band bus", "keys", "guitars", "glue", "parallel compression"],
    notes: "Clean, stereo-linked glue for groups: drums, backing vocals, the band or the main mix; insert it on a bus or the main L/R. Mix glue: 2:1, 30 ms attack, Auto release, aiming for 1-3 dB of reduction. Drum bus: 4:1 with a 10 ms attack that lets the hits through. Parallel drums: a heavy 10:1 squash blended at about 35%. Use the sidechain high-pass (80-150 Hz) so the kick or bass doesn't pump everything. More than 4-6 dB of reduction on a mix bus live usually means the input is too hot. For a single voice use the Vocal Opto instead.",
    source: "Church Hub's own Rust, written from Giannoulis, Massberg & Reiss, JAES 2012.",
    params: &PARAMS,
    presets: &PRESETS,
};

/// How many dB a level `over` the threshold is turned down, with a knee `width` dB wide.
#[inline]
pub fn gain_reduction(level_db: f32, threshold: f32, ratio: f32, knee: f32) -> f32 {
    let over = level_db - threshold;
    let slope = 1.0 - 1.0 / ratio.max(1.0);
    if knee > 0.0 && 2.0 * over.abs() <= knee {
        slope * (over + 0.5 * knee).powi(2) / (2.0 * knee)
    } else if over > 0.0 {
        slope * over
    } else {
        0.0
    }
}

/// Smooths a gain reduction (dB): attack, a fast release and, in auto mode, a slow release for
/// what was held long (sustained compression lets go slowly, a single hit quickly). `slow_share`
/// is how much of the reduction the slow stage holds back as it releases.
#[derive(Default, Clone, Copy)]
pub struct Ballistics {
    attack: f32,
    release: f32,
    slow_attack: f32,
    slow_release: f32,
    slow_share: f32,
    peak: f32,
    fast: f32,
    slow: f32,
}

impl Ballistics {
    pub fn set(&mut self, attack: f32, release: f32, slow_release: Option<(f32, f32)>, sample_rate: f32) {
        self.attack = coefficient(attack, sample_rate);
        self.release = coefficient(release, sample_rate);
        match slow_release {
            Some((slow, share)) => {
                self.slow_attack = coefficient(0.4, sample_rate);
                self.slow_release = coefficient(slow, sample_rate);
                self.slow_share = share;
            }
            None => {
                self.slow_attack = 1.0;
                self.slow_release = 0.0;
                self.slow_share = 0.0;
            }
        }
    }

    #[inline]
    pub fn process(&mut self, reduction: f32) -> f32 {
        // Decoupled peak detector: release from the peak, then the attack smooths the result.
        self.peak = reduction.max(self.release * self.peak + (1.0 - self.release) * reduction);
        self.fast = self.attack * self.fast + (1.0 - self.attack) * self.peak;
        let c = if self.fast > self.slow { self.slow_attack } else { self.slow_release };
        self.slow = c * self.slow + (1.0 - c) * self.fast;
        self.fast.max(self.fast + self.slow_share * (self.slow - self.fast))
    }

    pub fn reset(&mut self) {
        self.peak = 0.0;
        self.fast = 0.0;
        self.slow = 0.0;
    }
}

#[derive(Default)]
pub struct BusCompressor {
    sample_rate: f32,
    sidechain: Vec<Svf>,
    ballistics: Ballistics,
    settings: (f32, usize, f32),
    makeup: Smoothed,
    mix: Smoothed,
    sidechain_hp: Smoothed,
    filters_due: usize,
}

impl Plugin for BusCompressor {
    fn info(&self) -> &'static PluginInfo {
        &INFO
    }

    fn prepare(&mut self, sample_rate: f32, _max_block: usize, channels: usize) {
        self.sample_rate = sample_rate;
        self.sidechain = vec![Svf::new(SvfMode::HighPass, PARAMS[SIDECHAIN_HP].default, 0.707, 0.0, sample_rate); channels.max(1)];
        self.settings = (f32::NAN, usize::MAX, f32::NAN);
        for s in [&mut self.makeup, &mut self.mix, &mut self.sidechain_hp] {
            s.prepare(sample_rate);
            s.unprime();
        }
        self.filters_due = 0;
        self.ballistics.reset();
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        let sr = self.sample_rate;
        let (threshold, ratio, knee) = (params.get(THRESHOLD), params.get(RATIO), params.get(KNEE));
        let attack = params.get(ATTACK) * 0.001;
        let release = params.choice(RELEASE);
        if self.settings != (attack, release, 0.0) {
            let (fast, slow) = match RELEASE_SECONDS.get(release) {
                Some(&seconds) => (seconds, None),
                None => (0.1, Some((1.2, 1.0))),
            };
            self.ballistics.set(attack, fast, slow, sr);
            self.settings = (attack, release, 0.0);
        }
        let (makeup, mix, hp) = (params.get(MAKEUP), params.get(MIX) * 0.01, params.get(SIDECHAIN_HP));
        let channels = audio.channels().min(self.sidechain.len());
        let mut deepest = 0.0f32;
        for i in 0..audio.frames() {
            if self.filters_due == 0 {
                if !self.sidechain_hp.settled(hp) {
                    let f = self.sidechain_hp.next_steps(hp, super::CONTROL_STEP);
                    self.sidechain.iter_mut().for_each(|s| s.set(SvfMode::HighPass, f, 0.707, 0.0, sr));
                }
                self.filters_due = super::CONTROL_STEP;
            }
            self.filters_due -= 1;

            let mut level = 0.0f32;
            for c in 0..channels {
                let x = audio.channel(c)[i];
                level = level.max(self.sidechain[c].process(x).abs());
            }
            let reduction = self.ballistics.process(gain_reduction(to_db(level), threshold, ratio, knee));
            deepest = deepest.max(reduction);
            let gain = db(self.makeup.next(makeup) - reduction);
            let mix = self.mix.next(mix);
            for c in 0..audio.channels() {
                let sample = &mut audio.channel_mut(c)[i];
                *sample = blend(*sample, *sample * gain, mix);
            }
        }
        params.report(REDUCTION, deepest);
    }

    fn reset(&mut self) {
        self.ballistics.reset();
        self.sidechain.iter_mut().for_each(Svf::reset);
    }
}
