//! De-esser: a dynamic high shelf. The sibilance band (above the frequency) is detected against
//! the threshold *and* against the whole signal, so a loud bright note isn't mistaken for an "s";
//! then only the highs are turned down, by a shelf whose gain follows the detector sample by sample
//! (or everything, in wideband mode). At 0 dB the shelf is the identity, so with nothing to cut
//! the output is the input exactly.

use crate::dsp::envelope::Follower;
use crate::dsp::{db, to_db, Svf, SvfMode};
use crate::plugin::{AudioBlock, ParamInfo, Params, Plugin, PluginInfo, Preset, Smoothed};

const FREQUENCY: usize = 0;
const THRESHOLD: usize = 1;
const RANGE: usize = 2;
const MODE: usize = 3;
const LISTEN: usize = 4;
const REDUCTION: usize = 5;

/// The band counts fully as sibilance within this many dB of the whole signal, and not at all
/// twice as far below it.
const DOMINANCE_DB: f32 = 8.0;
const SHELF_Q: f32 = 0.6;
const RATIO: f32 = 4.0;
const MAX_CHANNELS: usize = 8;

static PARAMS: [ParamInfo; 6] = [
    ParamInfo::new("frequency", "Frequency", 2000.0, 12000.0, 6000.0, "Hz").help("Where the esses are: 5-6 kHz for male, 6-8 kHz for female voices."),
    ParamInfo::new("threshold", "Threshold", -50.0, 0.0, -28.0, "dB").help("Level where it starts to cut: lower means more de-essing."),
    ParamInfo::new("range", "Range", 0.0, 24.0, 10.0, "dB").help("The most it will cut, in dB."),
    ParamInfo::choice("mode", "Mode", 0, &["Split band", "Wideband"]).help("Split band cuts only the highs; Wideband turns the whole signal down."),
    ParamInfo::choice("listen", "Listen", 0, &["Off", "Sibilance"]).help("Sibilance: hear only the band it detects, to find the frequency."),
    ParamInfo::meter("reduction", "Reduction", 0.0, 24.0, "dB").help("Gain reduction right now, in dB."),
];

static PRESETS: [Preset; 4] = [
    Preset { name: "Female vocal", description: "Esses around 7-8 kHz", values: &[("frequency", 7500.0), ("threshold", -30.0), ("range", 10.0)] },
    Preset { name: "Male vocal", description: "Esses around 5-6 kHz", values: &[("frequency", 5500.0), ("threshold", -30.0), ("range", 10.0)] },
    Preset { name: "Gentle", description: "A few dB off only the harshest esses", values: &[("frequency", 6500.0), ("threshold", -24.0), ("range", 6.0)] },
    Preset { name: "Harsh mic", description: "A bright condenser on a sibilant singer", values: &[("frequency", 6000.0), ("threshold", -36.0), ("range", 14.0)] },
];

pub static INFO: PluginInfo = PluginInfo {
    id: "de-esser",
    name: "De-esser",
    category: "dynamics",
    description: "Turns down a singer's esses only when they stick out, leaving the rest of the voice alone.",
    tags: &["lead vocal", "backing vocals", "sibilance", "harsh vocal", "speech", "bright condenser mic", "esses"],
    notes: "Turns down esses and harsh 'sh' and 't' sounds only when they stick out. Insert it on the vocal channel, before the compressor and the reverb sends. Turn Listen on (you hear only what it reacts to) and sweep the frequency until the esses jump out (5-6 kHz male, 6-8 kHz female); turn Listen off and lower the threshold until the meter shows 3-8 dB on the esses. Split band leaves the rest of the voice untouched; Wideband turns the whole voice down on esses, which is gentler for light sibilance. Too much makes a singer lisp: use the least that works. It also keeps esses out of a bright plate.",
    source: "Church Hub's own Rust, written from standard split-band de-essing.",
    params: &PARAMS,
    presets: &PRESETS,
};

#[derive(Default)]
pub struct DeEsser {
    sample_rate: f32,
    split: Vec<Svf>,
    shelves: Vec<Svf>,
    band_level: Follower,
    full_level: Follower,
    smoothing: Follower,
    frequency: Smoothed,
    filters_due: usize,
}

impl Plugin for DeEsser {
    fn info(&self) -> &'static PluginInfo {
        &INFO
    }

    fn prepare(&mut self, sample_rate: f32, _max_block: usize, channels: usize) {
        self.sample_rate = sample_rate;
        // Up to 8 channels de-essed (a slot is mono or stereo); any beyond pass untouched.
        self.split = vec![Svf::new(SvfMode::HighPass, PARAMS[FREQUENCY].default, 0.707, 0.0, sample_rate); channels.clamp(1, MAX_CHANNELS)];
        self.shelves = self.split.clone();
        self.band_level.set(0.0005, 0.03, sample_rate);
        self.full_level.set(0.0005, 0.03, sample_rate);
        self.smoothing.set(0.0008, 0.06, sample_rate);
        self.frequency.prepare(sample_rate);
        self.frequency.unprime();
        self.filters_due = 0;
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        let sr = self.sample_rate;
        let (frequency, threshold, range) = (params.get(FREQUENCY), params.get(THRESHOLD), params.get(RANGE));
        let wideband = params.choice(MODE) == 1;
        let listen = params.choice(LISTEN) == 1;
        let channels = audio.channels().min(self.split.len());
        let mut deepest = 0.0f32;
        for i in 0..audio.frames() {
            if self.filters_due == 0 {
                if !self.frequency.settled(frequency) {
                    let f = self.frequency.next_steps(frequency, super::CONTROL_STEP);
                    self.split.iter_mut().for_each(|s| s.set(SvfMode::HighPass, f, 0.707, 0.0, sr));
                }
                self.filters_due = super::CONTROL_STEP;
            }
            self.filters_due -= 1;

            let mut band = [0.0f32; MAX_CHANNELS];
            let (mut band_peak, mut full_peak) = (0.0f32, 0.0f32);
            for (c, (split, high)) in self.split.iter_mut().zip(band.iter_mut()).enumerate().take(channels) {
                let x = audio.channel(c)[i];
                *high = split.process(x);
                let high = *high;
                band_peak = band_peak.max(high.abs());
                full_peak = full_peak.max(x.abs());
            }
            let band_db = to_db(self.band_level.process(band_peak));
            let full_db = to_db(self.full_level.process(full_peak));
            let sibilance = ((band_db - full_db + 2.0 * DOMINANCE_DB) / DOMINANCE_DB).clamp(0.0, 1.0);
            let target = ((band_db - threshold) * (1.0 - 1.0 / RATIO)).clamp(0.0, range) * sibilance;
            let reduction = self.smoothing.process(target);
            deepest = deepest.max(reduction);
            if listen {
                for (c, &high) in band.iter().enumerate().take(channels) {
                    audio.channel_mut(c)[i] = high;
                }
            } else if wideband {
                let gain = db(-reduction);
                for c in 0..channels {
                    audio.channel_mut(c)[i] *= gain;
                }
            } else {
                // The shelf's coefficients move with the reduction, so every channel shares them.
                let mut shelf = self.shelves[0];
                shelf.set(SvfMode::HighShelf, self.frequency.value(), SHELF_Q, -reduction, sr);
                for c in 0..channels {
                    self.shelves[c].copy_coefficients(&shelf);
                    let sample = &mut audio.channel_mut(c)[i];
                    *sample = self.shelves[c].process(*sample);
                }
            }
        }
        params.report(REDUCTION, deepest);
    }

    fn reset(&mut self) {
        self.split.iter_mut().for_each(Svf::reset);
        self.shelves.iter_mut().for_each(Svf::reset);
        self.band_level.value = 0.0;
        self.full_level.value = 0.0;
        self.smoothing.value = 0.0;
    }
}
