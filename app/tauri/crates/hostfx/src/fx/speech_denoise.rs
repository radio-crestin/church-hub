//! Speech noise removal: DeepFilterNet 3 (Hendrik Schröter et al., MIT/Apache-2.0), unchanged, run on
//! the CPU by tract with its model compiled in. It removes broadband and rustling noise between and
//! under the words of a voice, and keeps the voice's own brightness: what an EQ or an expander can't
//! do when the noise sits in the same band as the voice's presence.
//!
//! It works at 48 kHz in 10 ms hops, takes about 15 % of one core per voice on a Ryzen 5 3400G and
//! allocates per hop, so it always runs offloaded (`fx::offload`), on a worker thread of its own.
//! For speech mics only: on singing or instruments it removes what it takes for noise.

use super::offload::Effect;
use crate::plugin::{AudioBlock, ParamInfo, Params, PluginInfo, Preset};
use df::tract::{DfParams, DfTract, RuntimeParams};
use ndarray::Array2;

const REDUCTION: usize = 0;
const NOISE_ONLY: usize = 1;
const POST_FILTER: usize = 2;
const SNR: usize = 3;

static PARAMS: [ParamInfo; 4] = [
    ParamInfo::new("reduction", "Max reduction", 6.0, 60.0, 20.0, "dB").help("The most it takes the noise down: 12-20 dB keeps a natural room around the voice, 30 and more removes nearly all of it."),
    ParamInfo::new("noiseOnly", "Noise only below", -30.0, 0.0, -10.0, "dB").help("A hop whose speech-to-noise estimate is under this is taken for noise alone and turned down by the whole Max reduction. Lower keeps soft word endings and quiet syllables that the default (-10 dB, the model's own) can swallow."),
    ParamInfo::new("postFilter", "Post-filter", 0.0, 0.05, 0.0, "").help("The model's extra suppression between harmonics and in pauses (its authors suggest 0.02): cleaner, but more processed. 0 is off."),
    ParamInfo::meter("snr", "Speech to noise", -15.0, 40.0, "dB").help("The model's estimate of the voice over the noise in the last hop."),
];

static PRESETS: [Preset; 3] = [
    Preset { name: "Natural", description: "Rustle and hiss down, the room still there", values: &[("reduction", 15.0)] },
    Preset { name: "Clean", description: "A clean sermon or reading voice", values: &[("reduction", 24.0)] },
    Preset { name: "Studio", description: "As dry and quiet as it gets", values: &[("reduction", 40.0)] },
];

pub static INFO: PluginInfo = PluginInfo {
    id: "speech-denoise",
    name: "Speech denoise",
    category: "voice",
    description: "DeepFilterNet 3: removes noise (rustle, hiss, hum, room noise) from a voice in real time while keeping the voice clear and bright.",
    tags: &["speech", "preacher", "sermon", "readings", "rustle", "noise", "denoise", "broadcast", "livestream"],
    notes: "For speech mics only: on singing or instruments it will remove what it takes for noise. Put it first on the speech mic (after a high-pass, before the dynamics), so the expander and the levelers see a clean voice. Max reduction bounds how far noise is taken down: 15-24 dB sounds natural, more sounds dry. It adds 50-65 ms at the usual buffer sizes (its 40 ms window and lookahead, and the hand-over to its own thread), compensated by the mix; about 15 % of one core per voice on a 4-core desktop CPU, on its own thread. 48 kHz only.",
    source: "DeepFilterNet 3 (Hendrik Schröter, Tobias Rosenkranz, Alberto N. Escalante-B., Andreas Maier; MIT or Apache-2.0), model and code unchanged, run by tract (MIT or Apache-2.0); the wrapper is ours.",
    params: &PARAMS,
    presets: &PRESETS,
};

pub struct SpeechDenoise {
    model: Option<DfTract>,
    hop: usize,
    channels: usize,
    noisy: Array2<f32>,
    enhanced: Array2<f32>,
    /// Samples waiting for a full hop, and the last hop's output being played out (as in `speech_agc`).
    filled: usize,
    latency: usize,
    sent: f32,
}

impl Default for SpeechDenoise {
    fn default() -> Self {
        Self { model: None, hop: 480, channels: 1, noisy: Array2::zeros((1, 480)), enhanced: Array2::zeros((1, 480)), filled: 0, latency: 0, sent: f32::NAN }
    }
}

// Not a `Plugin`: its model isn't `Send`, so it only ever runs offloaded, built on its worker.
impl Effect for SpeechDenoise {
    fn prepare(&mut self, sample_rate: f32, _max_block: usize, channels: usize) {
        self.channels = channels.max(1);
        let rp = RuntimeParams::default_with_ch(self.channels).with_atten_lim(PARAMS[REDUCTION].default);
        match DfTract::new(DfParams::default(), &rp) {
            Ok(model) if model.sr as f32 == sample_rate => {
                self.hop = model.hop_size;
                // Its delay: the analysis window past the hop, and the model's lookahead hops, plus the
                // hop it waits to fill here.
                self.latency = (model.fft_size - model.hop_size) + model.lookahead * model.hop_size + model.hop_size;
                self.noisy = Array2::zeros((self.channels, self.hop));
                self.enhanced = Array2::zeros((self.channels, self.hop));
                self.model = Some(model);
            }
            other => {
                if let Err(e) = &other {
                    eprintln!("speech-denoise: the model didn't load: {e:#}");
                }
                // Another rate, or the model failed: pass through rather than fail the chain.
                self.model = None;
                self.latency = 0;
            }
        }
        self.filled = 0;
        self.sent = PARAMS[REDUCTION].default;
    }

    fn latency(&self) -> u32 {
        self.latency as u32
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        let Some(model) = self.model.as_mut() else { return };
        let reduction = params.get(REDUCTION);
        if reduction != self.sent {
            model.set_atten_lim(reduction);
            self.sent = reduction;
        }
        model.min_db_thresh = params.get(NOISE_ONLY);
        let beta = params.get(POST_FILTER);
        model.post_filter = beta > 0.0;
        model.post_filter_beta = beta;
        let (frames, channels) = (audio.frames(), audio.channels().min(self.channels));
        for i in 0..frames {
            for c in 0..channels {
                let x = audio.channel(c)[i];
                audio.channel_mut(c)[i] = self.enhanced[[c, self.filled]];
                self.noisy[[c, self.filled]] = x;
            }
            self.filled += 1;
            if self.filled == self.hop {
                self.filled = 0;
                match model.process(self.noisy.view(), self.enhanced.view_mut()) {
                    Ok(snr) => params.report(SNR, snr),
                    Err(_) => self.enhanced.assign(&self.noisy),
                }
            }
        }
    }

    fn reset(&mut self) {
        self.filled = 0;
        self.noisy.fill(0.0);
        self.enhanced.fill(0.0);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const RATE: usize = 48_000;

    /// What comes out for `input`, and the delay it comes with.
    fn denoised(input: &[f32], reduction: f32) -> (Vec<f32>, usize) {
        let mut dn = SpeechDenoise::default();
        let params = Params::new(&PARAMS);
        params.set(REDUCTION, reduction);
        dn.prepare(RATE as f32, 480, 1);
        let mut out = Vec::new();
        for block in input.chunks(480) {
            let mut data = block.to_vec();
            dn.process(&mut AudioBlock::new(&mut data, 480, 480, 1), &params);
            out.extend(data);
        }
        (out, dn.latency() as usize)
    }

    /// The delay it reports is the delay it has: a voiced, noisy signal lines up best at it.
    #[test]
    fn its_reported_latency_is_where_its_output_lines_up_with_its_input() {
        let n = RATE * 3;
        let input: Vec<f32> = (0..n)
            .map(|i| {
                let t = i as f32 / RATE as f32;
                let syllable = (std::f32::consts::PI * 3.0 * t).sin().abs();
                let buzz: f32 = (1..10).map(|h| (2.0 * std::f32::consts::PI * 150.0 * h as f32 * t).sin() / h as f32).sum();
                0.1 * syllable * buzz + 0.003 * (((i * 7919) % 2000) as f32 / 1000.0 - 1.0)
            })
            .collect();
        let (out, latency) = denoised(&input, 6.0);
        assert!(latency > 0);
        let correlation = |lag: usize| -> f64 { (lag..n).map(|i| out[i] as f64 * input[i - lag] as f64).sum() };
        let best = (0..latency * 2).max_by(|&a, &b| correlation(a).total_cmp(&correlation(b))).unwrap();
        assert!((best as i64 - latency as i64).abs() <= 2, "lines up at {best}, reports {latency}");
    }

    /// A reading voice stays as it is, and noise alone nearly goes: the model hears which is which.
    #[test]
    fn it_takes_the_noise_and_leaves_the_voice() {
        let recording = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/speech-librispeech-2277.wav");
        let speech: Vec<f32> = hound::WavReader::open(recording).unwrap().into_samples::<i16>().map(|s| s.unwrap() as f32 / 32768.0).collect();
        let mut rng = crate::dsp::random::Rng::new(5);
        let noise: Vec<f32> = (0..speech.len()).map(|_| 0.02 * rng.next_bipolar()).collect();
        // Once the model has settled, a second in.
        let change_db = |input: &[f32]| {
            let (out, _) = denoised(input, 40.0);
            let power = |x: &[f32]| x[RATE..].iter().map(|v| v * v).sum::<f32>();
            10.0 * (power(&out) / power(input)).log10()
        };
        let (of_noise, of_speech) = (change_db(&noise), change_db(&speech));
        println!("noise {of_noise:.3} dB, speech {of_speech:.3} dB");
        assert!(of_noise < -25.0, "the noise changed by {of_noise:.1} dB");
        assert!(of_speech.abs() < 1.0, "the speech changed by {of_speech:.1} dB");
    }
}
