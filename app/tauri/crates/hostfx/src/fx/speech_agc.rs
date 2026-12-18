//! Speech leveler: WebRTC's AGC2 (automatic gain control 2), from the pure-Rust port `sonora`
//! (BSD-3-Clause), unchanged: a neural voice-activity detector drives a speech-level estimator, and
//! an adaptive digital gain brings speech up to the set level at a limited rate, but never so far
//! that the background noise would rise above the noise ceiling. It holds still between phrases.
//!
//! WebRTC processes 10 ms frames, so the wrapper keeps a 10 ms FIFO: a fixed latency of one frame,
//! whatever block size the host uses. Changing a setting re-initialises the processing (WebRTC
//! allocates then); it happens only when a control moves, never per block.

use crate::plugin::{AudioBlock, ParamInfo, Params, Plugin, PluginInfo, Preset};
use sonora::config::{AdaptiveDigital, GainController2, MaxProcessingRate, Pipeline};
use sonora::{AudioProcessing, Config, StreamConfig};

const LEVEL: usize = 0;
const MAX_GAIN: usize = 1;
const RATE: usize = 2;
const NOISE: usize = 3;
const GAIN: usize = 4;
const CONTROLS: usize = 4;

static PARAMS: [ParamInfo; 5] = [
    ParamInfo::new("level", "Speech level", -40.0, -6.0, -22.0, "dBFS").help("The level speech is brought up to (RMS of the voice, not its peaks)."),
    ParamInfo::new("maxGain", "Max gain", 0.0, 40.0, 18.0, "dB").help("The most it raises a quiet voice (0 turns the leveler off). It never turns a voice down: put it after a compressor, or let the master leveler do that."),
    ParamInfo::new("rate", "Speed", 1.0, 20.0, 4.0, "dB/s").help("How fast the gain may move: slower is steadier, faster catches a new speaker sooner."),
    ParamInfo::new("noiseCeiling", "Noise ceiling", -80.0, -30.0, -62.0, "dBFS").help("The gain stops rising before the background (rustle, room) would go above this: the guard against lifting noise."),
    ParamInfo::meter("gain", "Gain", 0.0, 40.0, "dB").help("The gain applied over the last block."),
];

static PRESETS: [Preset; 3] = [
    Preset { name: "Sermon", description: "Preacher or teacher: steady, slow, noise kept down", values: &[("level", -22.0), ("maxGain", 15.0), ("rate", 3.0), ("noiseCeiling", -64.0)] },
    Preset { name: "Readings", description: "Several readers at one mic, levels differ", values: &[("level", -22.0), ("maxGain", 20.0), ("rate", 6.0), ("noiseCeiling", -62.0)] },
    Preset { name: "Prayer from the seats", description: "A voice far from a room mic: more gain, faster", values: &[("level", -24.0), ("maxGain", 30.0), ("rate", 8.0), ("noiseCeiling", -55.0)] },
];

pub static INFO: PluginInfo = PluginInfo {
    id: "speech-agc",
    name: "Speech leveler",
    category: "dynamics",
    description: "WebRTC AGC2: brings speech to a set level with a voice detector, holding still between phrases and never lifting the noise past a ceiling.",
    tags: &["speech", "preacher", "sermon", "readings", "prayer", "room mic", "broadcast", "livestream", "leveler", "agc"],
    notes: "For spoken voices only (it is trained on speech; on singing or instruments its voice detector is unreliable). It raises a quiet voice towards the speech level at the set speed and holds between phrases, so pauses aren't pulled up; the noise ceiling stops it before the rustle or room would rise above that level. It never turns a voice down: place it after the EQ and before a compressor, and let the master leveler handle loud passages. Latency 22-30 ms at the usual buffer sizes (one 10 ms WebRTC frame and the hand-over to its own thread), compensated by the mix. Changing a setting restarts its estimate for a moment.",
    source: "WebRTC's AGC2 (Google, BSD-3-Clause), from `sonora` (Rust port, BSD-3-Clause), unchanged; the wrapper is ours.",
    params: &PARAMS,
    presets: &PRESETS,
};

const FRAME: usize = 480;

pub struct SpeechAgc {
    apm: Option<AudioProcessing>,
    sample_rate: u32,
    channels: usize,
    frame: usize,
    /// Per channel: what came in since the last frame, and the last frame's output being played out.
    pending: Vec<Vec<f32>>,
    ready: Vec<Vec<f32>>,
    filled: usize,
    sent: [f32; CONTROLS],
}

impl Default for SpeechAgc {
    fn default() -> Self {
        Self { apm: None, sample_rate: 48_000, channels: 1, frame: FRAME, pending: Vec::new(), ready: Vec::new(), filled: 0, sent: [f32::NAN; CONTROLS] }
    }
}

impl SpeechAgc {
    fn build(&mut self, values: [f32; CONTROLS]) {
        let config = Config {
            pipeline: Pipeline { maximum_internal_processing_rate: MaxProcessingRate::Rate48kHz, ..Pipeline::default() },
            // WebRTC needs some gain to work with: no gain allowed is no leveler at all.
            gain_controller2: (values[MAX_GAIN] > 0.0).then(|| GainController2 {
                adaptive_digital: Some(AdaptiveDigital {
                    headroom_db: -values[LEVEL],
                    max_gain_db: values[MAX_GAIN],
                    initial_gain_db: 0.0,
                    max_gain_change_db_per_second: values[RATE],
                    max_output_noise_level_dbfs: values[NOISE],
                }),
                ..GainController2::default()
            }),
            ..Config::default()
        };
        let stream = StreamConfig::new(self.sample_rate, self.channels as u16);
        self.apm = Some(AudioProcessing::builder().config(config).capture_config(stream).build());
        self.sent = values;
    }
}

impl Plugin for SpeechAgc {
    fn info(&self) -> &'static PluginInfo {
        &INFO
    }

    fn prepare(&mut self, sample_rate: f32, _max_block: usize, channels: usize) {
        self.sample_rate = sample_rate as u32;
        self.channels = channels.max(1);
        self.frame = (sample_rate as usize / 100).max(1);
        self.pending = vec![vec![0.0; self.frame]; self.channels];
        self.ready = vec![vec![0.0; self.frame]; self.channels];
        self.filled = 0;
        let defaults = std::array::from_fn(|i| PARAMS[i].default);
        self.build(defaults);
    }

    fn latency(&self) -> u32 {
        self.frame as u32
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        let values: [f32; CONTROLS] = std::array::from_fn(|i| params.get(i));
        if values != self.sent {
            self.build(values);
        }
        let (frames, channels) = (audio.frames(), audio.channels().min(self.channels));
        let (mut power_in, mut power_out) = (0.0f32, 0.0f32);
        for i in 0..frames {
            for c in 0..channels {
                let x = audio.channel(c)[i];
                power_in += x * x;
                let y = self.ready[c][self.filled];
                self.pending[c][self.filled] = x;
                audio.channel_mut(c)[i] = y;
                power_out += y * y;
            }
            self.filled += 1;
            if self.filled == self.frame {
                self.filled = 0;
                if let Some(apm) = self.apm.as_mut() {
                    let src: [&[f32]; 2] = [&self.pending[0], &self.pending[(self.channels - 1).min(1)]];
                    let (first, rest) = self.ready.split_at_mut(1);
                    let mut dest: [&mut [f32]; 2] = [&mut first[0], rest.first_mut().map(|v| v.as_mut_slice()).unwrap_or(&mut [])];
                    let n = self.channels.min(2);
                    if apm.process_capture_f32(&src[..n], &mut dest[..n]).is_err() {
                        // An unsupported format: pass the frame through rather than go silent.
                        for c in 0..n {
                            dest[c].copy_from_slice(src[c]);
                        }
                    }
                }
            }
        }
        // Input and output power over the block (the output is a frame later, close enough on speech).
        let gain = if power_in > 1e-9 && power_out > 1e-12 { (10.0 * (power_out / power_in).log10()).max(0.0) } else { 0.0 };
        params.report(GAIN, gain);
    }

    fn reset(&mut self) {
        self.pending.iter_mut().chain(self.ready.iter_mut()).for_each(|v| v.fill(0.0));
        self.filled = 0;
        self.sent = [f32::NAN; CONTROLS];
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn speechy(i: usize, amplitude: f32) -> f32 {
        // A voiced, syllabic signal: a 140 Hz buzz with harmonics, 4 syllables a second.
        let t = i as f32 / 48_000.0;
        let syllable = (std::f32::consts::PI * 4.0 * t).sin().abs();
        let buzz: f32 = (1..12).map(|h| (2.0 * std::f32::consts::PI * 140.0 * h as f32 * t).sin() / h as f32).sum();
        amplitude * syllable * buzz * 0.3
    }

    #[test]
    fn with_no_gain_allowed_it_passes_speech_through_one_frame_late() {
        let mut agc = SpeechAgc::default();
        let params = Params::new(&PARAMS);
        params.set(MAX_GAIN, 0.0);
        agc.prepare(48_000.0, 480, 1);
        assert_eq!(agc.latency(), 480);
        let input: Vec<f32> = (0..48_000).map(|i| speechy(i, 0.05)).collect();
        let mut out = Vec::new();
        for block in input.chunks(480) {
            let mut data = block.to_vec();
            agc.process(&mut AudioBlock::new(&mut data, 480, 480, 1), &params);
            out.extend(data);
        }
        let worst = (480..out.len()).map(|i| (out[i] - input[i - 480]).abs()).fold(0.0f32, f32::max);
        assert!(worst < 1e-4, "off by {worst}");
    }

    #[test]
    fn offloaded_the_audio_side_never_allocates() {
        let mut agc = crate::fx::create("speech-agc").unwrap();
        let params = Params::new(agc.info().params);
        agc.prepare(48_000.0, 480, 1);
        let mut data: Vec<f32> = (0..480).map(|i| speechy(i, 0.05)).collect();
        assert_no_alloc::assert_no_alloc(|| {
            for b in 0..100 {
                for (i, x) in data.iter_mut().enumerate() {
                    *x = speechy(b * 480 + i, 0.05);
                }
                if b == 50 {
                    params.set(LEVEL, -18.0);
                }
                agc.process(&mut AudioBlock::new(&mut data, 480, 480, 1), &params);
            }
        });
    }
}
