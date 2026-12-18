//! The host effects library: reverbs, delays, dynamics, saturation, EQ and modulation, each a
//! `Plugin`: ours, written in Rust, and thirteen Airwindows effects compiled in
//! (`airwindows`). Sources and licences: THIRD_PARTY.md.
//!
//! Every effect reads its parameters once per block and smooths them per sample (or per
//! `CONTROL_STEP` samples for filter coefficients), so moving a control never zippers.

pub mod airwindows;
pub mod analyzer;
pub mod chorus;
pub mod compressor;
pub mod deesser;
pub mod echo;
pub mod limiter;
pub mod loudness_leveler;
pub mod offload;
pub mod opto;
pub mod plate;
pub mod reverb;
pub mod saturator;
pub mod signalsmith;
pub mod speech_agc;
pub mod speech_denoise;
pub mod voice_isolator;

#[cfg(test)]
mod tests;

use crate::plugin::{AudioBlock, Plugin, PluginInfo};
use std::time::Duration;

/// Samples between filter-coefficient updates while a control moves (0.33 ms at 48 kHz).
pub const CONTROL_STEP: usize = 16;

/// The effects, by id, in the order the app lists them: ours, then Signalsmith's and WebRTC's, then the Airwindows ones.
pub const IDS: [&str; 33] = [
    "plate", "hall", "room", "tempo-delay", "slapback", "bus-comp", "vocal-opto", "de-esser", "limiter", "saturator", "chorus",
    "ss-eq", "ss-dynamics", "ss-limiter", "ss-reverb", "speech-agc", "speech-denoise", "voice-isolator", "loudness-leveler", "ai-analyzer",
    "aw-buttercomp2", "aw-pressure5", "aw-debess", "aw-point", "aw-channel9", "aw-totape8", "aw-tube2", "aw-air4", "aw-baxandall2",
    "aw-kplated", "aw-galactic3", "aw-verbity2", "aw-doublelay",
];

pub fn create(id: &str) -> Option<Box<dyn Plugin>> {
    Some(match id {
        "plate" => Box::<plate::Plate>::default(),
        "hall" => Box::new(reverb::FdnReverb::hall()),
        "room" => Box::new(reverb::FdnReverb::room()),
        "tempo-delay" => Box::new(echo::Echo::tempo()),
        "slapback" => Box::new(echo::Echo::slapback()),
        "bus-comp" => Box::<compressor::BusCompressor>::default(),
        "vocal-opto" => Box::<opto::Opto>::default(),
        "de-esser" => Box::<deesser::DeEsser>::default(),
        "limiter" => Box::<limiter::Limiter>::default(),
        "saturator" => Box::<saturator::Saturator>::default(),
        "chorus" => Box::<chorus::Chorus>::default(),
        "loudness-leveler" => Box::<loudness_leveler::LoudnessLeveler>::default(),
        "ai-analyzer" => Box::<analyzer::Analyzer>::default(),
        // WebRTC allocates per frame: it runs on a worker thread of its own, a frame in well under 5 ms.
        "speech-agc" => Box::new(offload::Offload::new(&speech_agc::INFO, || Box::new(speech_agc::SpeechAgc::default()), 480, Duration::from_millis(5))),
        // DeepFilterNet allocates per hop and takes ~15 % of a core, in bursts: on a worker thread too, a hop's
        // time (10 ms) for each hop.
        "speech-denoise" => Box::new(offload::Offload::new(&speech_denoise::INFO, || Box::new(speech_denoise::SpeechDenoise::default()), 480, Duration::from_millis(10))),
        // Inworld's voice isolator: a GPU model through ONNX Runtime, on a worker thread too; a device slower than
        // a hop's 10 ms can't run it live (`voice_isolator::LIVE_BUDGET`).
        "voice-isolator" => Box::new(offload::Offload::new(&voice_isolator::INFO, || Box::new(voice_isolator::VoiceIsolator::default()), 480, Duration::from_millis(10))),
        _ => return signalsmith::create(id).or_else(|| airwindows::create(id)),
    })
}

pub fn infos() -> impl Iterator<Item = &'static PluginInfo> {
    IDS.iter().filter_map(|id| create(id)).map(|p| p.info())
}

/// A stereo effect on a block of any width: one channel feeds both sides and gets their average
/// back (a mono insert); two are left and right; more get copies of left and right.
#[derive(Default)]
pub struct Stereo {
    scratch: Vec<f32>,
}

impl Stereo {
    pub fn prepare(&mut self, max_block: usize) {
        self.scratch = vec![0.0; max_block];
    }

    /// Runs `f` on the block's left and right. Take the `Stereo` out of the effect first
    /// (`std::mem::take`, which doesn't allocate) so `f` can borrow the effect.
    #[inline]
    pub fn run(&mut self, audio: &mut AudioBlock, mut f: impl FnMut(&mut [f32], &mut [f32])) {
        let frames = audio.frames();
        match audio.channels() {
            0 => {}
            1 => {
                let right = &mut self.scratch[..frames];
                let left = audio.channel_mut(0);
                right.copy_from_slice(left);
                f(left, right);
                for (l, r) in left.iter_mut().zip(right.iter()) {
                    *l = 0.5 * (*l + r);
                }
            }
            channels => {
                let (left, right) = audio.pair_mut(0, 1);
                f(left, right);
                for c in 2..channels {
                    let source = c % 2;
                    let (from, to) = audio.pair_mut(source, c);
                    to.copy_from_slice(from);
                }
            }
        }
    }
}

/// Equal-gain dry/wet: `mix` 0 is the dry signal exactly, 1 the wet.
#[inline]
pub fn blend(dry: f32, wet: f32, mix: f32) -> f32 {
    dry + (wet - dry) * mix
}

/// Mid/side width on a stereo pair: 0 mono, 1 as is.
#[inline]
pub fn widen(left: f32, right: f32, width: f32) -> (f32, f32) {
    let mid = 0.5 * (left + right);
    let side = 0.5 * (left - right) * width;
    (mid + side, mid - side)
}
