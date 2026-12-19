//! Loudness leveler: keeps a mix at a loudness target (−16 LUFS by default) by moving one gain.
//! The measuring is the `ebur128` crate's (EBU R128 / ITU-R BS.1770, MIT); ours is only the control
//! loop around it: which moments count, and how fast the gain may move.
//!
//! Every 100 ms it reads the momentary loudness (400 ms) and the last 100 ms, and ramps the gain
//! across the next 100 ms (reading more often only costs CPU: each reading sums its whole window).
//! Only moments that the largest boost would bring within `gate` LU of the target teach its estimate
//! (an average with a 3 s memory): pauses, noise and silence between parts leave the gain where it
//! is, so they are never pulled up, while a quiet voice that can be reached is. The gain moves at
//! `speed` dB/s, faster the further off it is, down twice as fast as up, and four times when the
//! output is well over the target right now.

use crate::plugin::{AudioBlock, ParamInfo, Params, Plugin, PluginInfo, Preset};
use ebur128::{EbuR128, Mode};

const TARGET: usize = 0;
const MAX_BOOST: usize = 1;
const MAX_CUT: usize = 2;
const SPEED: usize = 3;
const GATE: usize = 4;
const GAIN: usize = 5;
const MOMENTARY: usize = 6;

const ESTIMATE_SECONDS: f64 = 3.0;
const ABSOLUTE_GATE_LUFS: f64 = -70.0;

static PARAMS: [ParamInfo; 7] = [
    ParamInfo::new("target", "Target", -30.0, -10.0, -16.0, "LUFS").help("The loudness it keeps the programme at (integrated, EBU R128): −16 for most church and speech streams, −14 for YouTube's normalisation."),
    ParamInfo::new("maxBoost", "Max boost", 0.0, 40.0, 10.0, "dB").help("The most it raises a quiet passage: 6-10 dB on a master, up to 30 dB on a room mic that must bring up one voice from the seats."),
    ParamInfo::new("maxCut", "Max cut", 0.0, 20.0, 10.0, "dB").help("The most it lowers a loud passage."),
    ParamInfo::new("speed", "Speed", 0.5, 10.0, 2.0, "dB/s").help("How fast the gain moves at the least; further off target it moves faster. Slow (1-3) is inaudible."),
    ParamInfo::new("gate", "Gate", 5.0, 30.0, 15.0, "LU").help("Moments more than this far under the target, even with the largest boost, don't count: pauses and noise keep the gain where it is."),
    ParamInfo::meter("gain", "Gain", -20.0, 20.0, "dB").help("The gain it applies now."),
    ParamInfo::meter("momentary", "Input loudness", -70.0, 0.0, "LUFS").help("The momentary (400 ms) loudness of what comes in."),
];

static PRESETS: [Preset; 3] = [
    Preset { name: "Broadcast −16", description: "Church or speech livestream, slow and inaudible", values: &[("target", -16.0), ("maxBoost", 10.0), ("maxCut", 10.0), ("speed", 2.0), ("gate", 15.0)] },
    Preset { name: "YouTube −14", description: "Matches YouTube's playback level", values: &[("target", -14.0), ("maxBoost", 10.0), ("maxCut", 10.0), ("speed", 2.0), ("gate", 15.0)] },
    Preset { name: "Gentle", description: "Small corrections only, leaves the dynamics", values: &[("target", -16.0), ("maxBoost", 4.0), ("maxCut", 4.0), ("speed", 1.0), ("gate", 12.0)] },
];

pub static INFO: PluginInfo = PluginInfo {
    id: "loudness-leveler",
    name: "Loudness leveler",
    category: "dynamics",
    description: "Keeps a whole mix at a loudness target (LUFS) by slowly riding one gain, measured with EBU R128; holds still in pauses.",
    tags: &["master", "livestream", "broadcast", "loudness", "LUFS", "leveler", "agc", "constant volume"],
    notes: "Put it on the master before the true-peak limiter. It evens out speech, singing and quiet parts over seconds (a compressor can't: a song's peaks are 10 dB higher than speech at the same loudness). Pauses and anything more than the gate under the target are ignored, so it never pulls up noise. Max boost/cut bound what it can do; speed 1-3 dB/s is inaudible. Not for single channels: use a compressor or the speech leveler there.",
    source: "Loudness measured by the `ebur128` crate (EBU R128, MIT, a port of libebur128); the control loop is ours.",
    params: &PARAMS,
    presets: &PRESETS,
};

pub struct LoudnessLeveler {
    meter: Option<EbuR128>,
    channels: usize,
    sub_block: usize,
    filled: usize,
    estimate_power: f64,
    estimate_ready: bool,
    gain_db: f32,
    gain_from: f32,
    gain_to: f32,
    momentary: f64,
    planar: Vec<Vec<f32>>,
}

impl Default for LoudnessLeveler {
    fn default() -> Self {
        Self { meter: None, channels: 1, sub_block: 480, filled: 0, estimate_power: 0.0, estimate_ready: false, gain_db: 0.0, gain_from: 1.0, gain_to: 1.0, momentary: -120.0, planar: Vec::new() }
    }
}

fn lufs_to_power(lufs: f64) -> f64 {
    10f64.powf((lufs + 0.691) / 10.0)
}

fn power_to_lufs(power: f64) -> f64 {
    -0.691 + 10.0 * power.max(1e-20).log10()
}

impl LoudnessLeveler {
    /// One 100 ms step: read the loudness, choose the gain for the next step.
    fn decide(&mut self, params: &Params) {
        let Some(meter) = self.meter.as_ref() else { return };
        let momentary = meter.loudness_momentary().unwrap_or(f64::NEG_INFINITY);
        let recent = meter.loudness_window(100).unwrap_or(f64::NEG_INFINITY);
        self.momentary = momentary.max(-120.0);
        let target = params.get(TARGET) as f64;
        let gate = target - params.get(GATE) as f64;
        let gain = self.gain_db as f64;
        // Within reach: what the largest boost would make of it.
        let reach = params.get(MAX_BOOST) as f64;
        let active = momentary > ABSOLUTE_GATE_LUFS && momentary + reach > gate && recent + reach > gate;
        let mut wanted = self.gain_db;
        if active {
            let power = lufs_to_power(momentary);
            let step_seconds = self.sub_block as f64 / meter.rate() as f64;
            let c = (-step_seconds / ESTIMATE_SECONDS).exp();
            self.estimate_power = if self.estimate_ready { power + (self.estimate_power - power) * c } else { power };
            self.estimate_ready = true;
            wanted = ((target - power_to_lufs(self.estimate_power)) as f32).clamp(-params.get(MAX_CUT), params.get(MAX_BOOST));
        }
        let error = wanted - self.gain_db;
        let mut rate = params.get(SPEED) * (1.0 + error.abs() / 6.0);
        if error < 0.0 {
            rate *= if momentary + gain > target + 6.0 { 4.0 } else { 2.0 };
        }
        let step = rate * self.sub_block as f32 / meter.rate() as f32;
        self.gain_db += error.clamp(-step, step);
        // A changed limit takes effect at once.
        self.gain_db = self.gain_db.clamp(-params.get(MAX_CUT), params.get(MAX_BOOST));
        self.gain_from = self.gain_to;
        self.gain_to = crate::dsp::db(self.gain_db);
        params.report(GAIN, self.gain_db);
        params.report(MOMENTARY, self.momentary as f32);
    }
}

impl Plugin for LoudnessLeveler {
    fn info(&self) -> &'static PluginInfo {
        &INFO
    }

    fn prepare(&mut self, sample_rate: f32, max_block: usize, channels: usize) {
        self.channels = channels.max(1);
        let mut meter = EbuR128::new(self.channels as u32, sample_rate as u32, Mode::M).expect("a loudness meter");
        let _ = meter.set_max_window(400);
        self.meter = Some(meter);
        self.sub_block = (sample_rate as usize / 10).max(1);
        self.planar = vec![vec![0.0; max_block.max(1)]; self.channels];
        self.reset();
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        let frames = audio.frames();
        let channels = audio.channels().min(self.channels);
        let mut i = 0;
        while i < frames {
            let n = (self.sub_block - self.filled).min(frames - i);
            // Measure what comes in, before the gain.
            if let Some(meter) = self.meter.as_mut() {
                let slices: [&[f32]; 2] = [&audio.channel(0)[i..i + n], &audio.channel((channels - 1).min(1))[i..i + n]];
                let _ = meter.add_frames_planar_f32(&slices[..channels.min(2)]);
            }
            for c in 0..channels {
                for (k, x) in audio.channel_mut(c)[i..i + n].iter_mut().enumerate() {
                    let t = (self.filled + k + 1) as f32 / self.sub_block as f32;
                    *x *= self.gain_from + (self.gain_to - self.gain_from) * t;
                }
            }
            self.filled += n;
            i += n;
            if self.filled == self.sub_block {
                self.filled = 0;
                self.decide(params);
            }
        }
    }

    fn reset(&mut self) {
        if let Some(meter) = self.meter.as_mut() {
            meter.reset();
        }
        self.filled = 0;
        self.estimate_ready = false;
        self.gain_db = 0.0;
        self.gain_from = 1.0;
        self.gain_to = 1.0;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SR: f32 = 48_000.0;

    /// Feeds a 1 kHz sine at `amplitude` (both channels) for `seconds`; returns the output's loudness over the last 3 s.
    fn run(leveler: &mut LoudnessLeveler, params: &Params, amplitude: f32, seconds: f32) -> f64 {
        let mut meter = EbuR128::new(2, 48_000, Mode::S).unwrap();
        let blocks = (seconds * SR / 480.0) as usize;
        for b in 0..blocks {
            let mut data: Vec<f32> = (0..480).map(|i| amplitude * (2.0 * std::f32::consts::PI * 1000.0 * (b * 480 + i) as f32 / SR).sin()).collect();
            data.extend(data.clone());
            leveler.process(&mut AudioBlock::new(&mut data, 480, 480, 2), params);
            meter.add_frames_planar_f32(&[&data[..480], &data[480..]]).unwrap();
        }
        meter.loudness_shortterm().unwrap()
    }

    #[test]
    fn quiet_and_loud_programmes_end_up_at_the_target() {
        for amplitude in [0.1f32, 0.25] {
            let mut l = LoudnessLeveler::default();
            let params = Params::new(&PARAMS);
            l.prepare(SR, 480, 2);
            let lufs = run(&mut l, &params, amplitude, 30.0);
            assert!((lufs + 16.0).abs() < 0.5, "{amplitude} → {lufs:.2} LUFS");
        }
    }

    #[test]
    fn a_pause_far_under_the_target_leaves_the_gain_alone() {
        let mut l = LoudnessLeveler::default();
        let params = Params::new(&PARAMS);
        l.prepare(SR, 480, 2);
        run(&mut l, &params, 0.1, 20.0);
        let gain = params.get(GAIN);
        run(&mut l, &params, 0.001, 10.0);
        assert!((params.get(GAIN) - gain).abs() < 0.05, "{gain} → {}", params.get(GAIN));
    }
}
