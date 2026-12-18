//! Vocal opto compressor in the manner of the LA-2A: two knobs (peak reduction, gain), a gentle
//! ratio that rises with level, ~10 ms attack and the optical cell's two-stage release — about
//! half the reduction lets go in 60 ms, the rest over 0.5–5 s, longer the longer it has been
//! compressing. Built from the published behaviour of the T4 cell (Universal Audio's LA-2A manual;
//! Giannoulis et al. 2012 for the detector), not a circuit model: no permissive circuit model of
//! the LA-2A or 1176 exists (the open ones are GPL).

use super::blend;
use super::compressor::{gain_reduction, Ballistics};
use crate::dsp::envelope::coefficient;
use crate::dsp::{db, to_db, Svf, SvfMode};
use crate::plugin::{AudioBlock, ParamInfo, Params, Plugin, PluginInfo, Preset, Smoothed};

const PEAK_REDUCTION: usize = 0;
const GAIN: usize = 1;
const MODE: usize = 2;
const EMPHASIS: usize = 3;
const MIX: usize = 4;
const REDUCTION: usize = 5;

static PARAMS: [ParamInfo; 6] = [
    ParamInfo::new("peakReduction", "Peak reduction", 0.0, 100.0, 40.0, "").help("How much it compresses (drives the optical cell): raise until 3-6 dB of reduction on loud phrases."),
    ParamInfo::new("gain", "Gain", 0.0, 30.0, 4.0, "dB").help("Output level after compression."),
    ParamInfo::choice("mode", "Mode", 0, &["Compress", "Limit"]).help("Compress: gentle, about 3:1; Limit: firmer, about 10:1, for peaks."),
    ParamInfo::new("emphasis", "HF emphasis", 0.0, 100.0, 30.0, "%").help("Makes the detector more sensitive to highs, so bright, harsh notes are tamed more."),
    ParamInfo::new("mix", "Mix", 0.0, 100.0, 100.0, "%").help("Parallel blend for a more natural sound."),
    ParamInfo::meter("reduction", "Reduction", 0.0, 24.0, "dB").help("Gain reduction right now, in dB."),
];

static PRESETS: [Preset; 4] = [
    Preset { name: "Lead vocal", description: "3-6 dB of smooth levelling on a lead singer", values: &[("peakReduction", 45.0), ("gain", 5.0), ("emphasis", 30.0)] },
    Preset { name: "Dynamic singer", description: "More reduction for a singer who goes from whisper to belt", values: &[("peakReduction", 60.0), ("gain", 8.0), ("emphasis", 40.0)] },
    Preset { name: "Backing vocals", description: "Holds backing singers steady under the lead", values: &[("peakReduction", 55.0), ("gain", 6.0), ("mode", 1.0), ("emphasis", 45.0)] },
    Preset { name: "Speech", description: "Even level for talking and announcements", values: &[("peakReduction", 50.0), ("gain", 6.0), ("emphasis", 20.0)] },
];

pub static INFO: PluginInfo = PluginInfo {
    id: "vocal-opto",
    name: "Vocal Opto",
    category: "dynamics",
    description: "LA-2A-style optical leveller: smooth, program-dependent vocal compression with two knobs.",
    tags: &["lead vocal", "backing vocals", "speech", "pastor", "presenter", "dynamic singer", "bass", "acoustic guitar", "levelling"],
    notes: "The go-to vocal compressor: smooth, program-dependent levelling in the manner of an LA-2A, with two knobs. Insert it on the vocal channel. Raise Peak reduction until the meter shows 3-6 dB on loud phrases, then match the level with Gain. Dynamic singer for whisper-to-belt voices; Speech for talkers and pastors. HF emphasis makes it react more to bright, harsh notes. Its 10 ms attack lets very sharp peaks through: follow it with the channel compressor or the Limiter if you need hard control. Also good on bass and acoustic guitar.",
    source: "Church Hub's own Rust, written from the published behaviour of the LA-2A's T4 opto cell.",
    params: &PARAMS,
    presets: &PRESETS,
};

#[derive(Default)]
pub struct Opto {
    sample_rate: f32,
    emphasis: Vec<Svf>,
    ballistics: Ballistics,
    /// How long it has been compressing lately, 0-1: sets the slow release.
    memory: f32,
    memory_up: f32,
    memory_down: f32,
    gain: Smoothed,
    mix: Smoothed,
    emphasis_db: Smoothed,
    filters_due: usize,
}

impl Plugin for Opto {
    fn info(&self) -> &'static PluginInfo {
        &INFO
    }

    fn prepare(&mut self, sample_rate: f32, _max_block: usize, channels: usize) {
        self.sample_rate = sample_rate;
        self.emphasis = vec![Svf::new(SvfMode::HighShelf, 2500.0, 0.707, 0.0, sample_rate); channels.max(1)];
        self.memory_up = coefficient(2.0, sample_rate);
        self.memory_down = coefficient(8.0, sample_rate);
        for s in [&mut self.gain, &mut self.mix, &mut self.emphasis_db] {
            s.prepare(sample_rate);
            s.unprime();
        }
        self.ballistics.reset();
        self.memory = 0.0;
        self.filters_due = 0;
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        let sr = self.sample_rate;
        // Peak reduction drives the cell: none at 0, a -40 dB threshold at 100.
        let threshold = -0.4 * params.get(PEAK_REDUCTION);
        let limit = params.choice(MODE) == 1;
        let (ratio, knee) = if limit { (10.0, 6.0) } else { (3.0, 12.0) };
        // The slow half's time constant: full release in ~0.5 s after a moment, ~5 s after minutes.
        let slow = 0.15 + 1.35 * self.memory;
        self.ballistics.set(0.010, 0.060, Some((slow, 0.5)), sr);
        let (gain, mix, emphasis) = (params.get(GAIN), params.get(MIX) * 0.01, params.get(EMPHASIS) * 0.1);
        let channels = audio.channels().min(self.emphasis.len());
        let mut deepest = 0.0f32;
        for i in 0..audio.frames() {
            if self.filters_due == 0 {
                if !self.emphasis_db.settled(emphasis) {
                    let e = self.emphasis_db.next_steps(emphasis, super::CONTROL_STEP);
                    self.emphasis.iter_mut().for_each(|f| f.set(SvfMode::HighShelf, 2500.0, 0.707, e, sr));
                }
                self.filters_due = super::CONTROL_STEP;
            }
            self.filters_due -= 1;

            let mut level = 0.0f32;
            for c in 0..channels {
                level = level.max(self.emphasis[c].process(audio.channel(c)[i]).abs());
            }
            let target = gain_reduction(to_db(level), threshold, ratio, knee);
            let reduction = self.ballistics.process(target);
            let busy = if reduction > 1.0 { 1.0 } else { 0.0 };
            let c = if busy > self.memory { self.memory_up } else { self.memory_down };
            self.memory = c * self.memory + (1.0 - c) * busy;
            deepest = deepest.max(reduction);
            let g = db(self.gain.next(gain) - reduction);
            let mix = self.mix.next(mix);
            for c in 0..audio.channels() {
                let sample = &mut audio.channel_mut(c)[i];
                *sample = blend(*sample, *sample * g, mix);
            }
        }
        params.report(REDUCTION, deepest);
    }

    fn reset(&mut self) {
        self.ballistics.reset();
        self.emphasis.iter_mut().for_each(Svf::reset);
        self.memory = 0.0;
    }
}
