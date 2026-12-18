//! Thirteen of Chris Johnson's Airwindows effects (MIT), compiled from vendor/airwindows and wrapped
//! as host effects: compressors, a de-esser, a transient shaper, console, tape and tube colour, two
//! EQs, three reverbs and a doubler. Each keeps its own sound; the wrapper adds what live use needs:
//! controls in real units with help, smoothing (a moving control reaches the effect every
//! `CONTROL_STEP` samples), a click-free dry/wet of our own, presets, and notes for Claude.
//!
//! Airwindows controls run from 0 to 1; each of our parameters says how it maps onto one
//! (`Drive::Control`), or is our dry/wet (`Drive::Mix`). Controls we don't expose are pinned
//! (`Spec::pinned`): every effect's own dry/wet is pinned fully wet, so ours does the blending.

use super::{blend, Stereo, CONTROL_STEP};
use crate::plugin::{AudioBlock, ParamInfo, Params, Plugin, PluginInfo, Preset, Smoothed};
use std::ffi::{c_char, c_int, CStr};
use std::ptr::NonNull;

#[repr(C)]
struct RawEffect {
    _opaque: [u8; 0],
}

extern "C" {
    fn airwindows_create(name: *const c_char) -> *mut RawEffect;
    fn airwindows_destroy(effect: *mut RawEffect);
    fn airwindows_set_sample_rate(effect: *mut RawEffect, rate: f32);
    fn airwindows_set_parameter(effect: *mut RawEffect, index: c_int, value: f32);
    fn airwindows_process(effect: *mut RawEffect, inputs: *mut *mut f32, outputs: *mut *mut f32, frames: c_int);
}

/// What one of our parameters drives.
#[derive(Clone, Copy)]
pub enum Drive {
    /// An Airwindows control, from our value.
    Control(usize, fn(f32) -> f32),
    /// Our dry/wet, in percent, after the effect.
    Mix,
}

pub struct Spec {
    /// The Airwindows effect's name, as `shim.cpp` knows it.
    class: &'static CStr,
    info: PluginInfo,
    /// One per parameter of `info`.
    drives: &'static [Drive],
    /// Controls set once and never exposed: (control, value).
    pinned: &'static [(usize, f32)],
}

/// Most controls: a percentage onto 0-1.
fn percent(v: f32) -> f32 {
    v * 0.01
}

/// -100 to 100 % onto 0-1, 0 % in the middle.
fn bipolar(v: f32) -> f32 {
    (v + 100.0) / 200.0
}

/// The most parameters an effect here has.
const MAX_PARAMS: usize = 10;

pub struct Airwindows {
    spec: &'static Spec,
    effect: NonNull<RawEffect>,
    stereo: Stereo,
    dry: [Vec<f32>; 2],
    /// What the effect gets: the input clipped to ±1. Airwindows effects are made for at most 0 dBFS
    /// (Verbity2's feedback runs away above it), and the mixer's USB audio never exceeds it anyway.
    input: [Vec<f32>; 2],
    smooth: [Smoothed; MAX_PARAMS],
    /// The value each Airwindows control was last set to.
    sent: [f32; MAX_PARAMS],
}

// The effect is only ever used by whoever owns the `Airwindows`.
unsafe impl Send for Airwindows {}

impl Airwindows {
    fn new(spec: &'static Spec) -> Self {
        let effect = NonNull::new(unsafe { airwindows_create(spec.class.as_ptr()) }).unwrap_or_else(|| panic!("{:?} is not in vendor/airwindows/shim.cpp", spec.class));
        for &(control, value) in spec.pinned {
            unsafe { airwindows_set_parameter(effect.as_ptr(), control as c_int, value) };
        }
        Self { spec, effect, stereo: Stereo::default(), dry: Default::default(), input: Default::default(), smooth: Default::default(), sent: [f32::NAN; MAX_PARAMS] }
    }

    /// Sends the controls `targets` call for (smoothed `steps` samples further), only those that changed.
    fn update_controls(&mut self, targets: &[f32], steps: usize) {
        let params = self.spec.info.params;
        for (i, drive) in self.spec.drives.iter().enumerate() {
            let Drive::Control(control, map) = *drive else { continue };
            let value = if params[i].choices.is_empty() { self.smooth[i].next_steps(targets[i], steps) } else { targets[i] };
            let value = map(value).clamp(0.0, 1.0);
            if value != self.sent[control] {
                self.sent[control] = value;
                unsafe { airwindows_set_parameter(self.effect.as_ptr(), control as c_int, value) };
            }
        }
    }

    fn controls_settled(&self, targets: &[f32]) -> bool {
        self.spec.drives.iter().enumerate().all(|(i, drive)| matches!(drive, Drive::Mix) || !self.spec.info.params[i].choices.is_empty() || self.smooth[i].settled(targets[i]))
    }

    fn run(&mut self, left: &mut [f32], right: &mut [f32], targets: &[f32]) {
        let frames = left.len();
        for (c, channel) in [&*left, &*right].into_iter().enumerate() {
            self.dry[c][..frames].copy_from_slice(channel);
            for (to, &x) in self.input[c][..frames].iter_mut().zip(channel) {
                // `clamp` passes a NaN through, and Airwindows' feedback would keep it forever.
                *to = if x.is_finite() { x.clamp(-1.0, 1.0) } else { 0.0 };
            }
        }
        let mix = self.spec.drives.iter().position(|d| matches!(d, Drive::Mix));
        let mut start = 0;
        while start < frames {
            let len = if self.controls_settled(targets) { frames - start } else { CONTROL_STEP.min(frames - start) };
            self.update_controls(targets, len);
            let mut inputs = [self.input[0][start..].as_mut_ptr(), self.input[1][start..].as_mut_ptr()];
            let mut outputs = [left[start..].as_mut_ptr(), right[start..].as_mut_ptr()];
            unsafe { airwindows_process(self.effect.as_ptr(), inputs.as_mut_ptr(), outputs.as_mut_ptr(), len as c_int) };
            start += len;
        }
        if let Some(m) = mix {
            for i in 0..frames {
                let mix = self.smooth[m].next(targets[m]) * 0.01;
                left[i] = blend(self.dry[0][i], left[i], mix);
                right[i] = blend(self.dry[1][i], right[i], mix);
            }
        }
    }
}

impl Drop for Airwindows {
    fn drop(&mut self) {
        unsafe { airwindows_destroy(self.effect.as_ptr()) };
    }
}

impl Plugin for Airwindows {
    fn info(&self) -> &'static PluginInfo {
        &self.spec.info
    }

    fn prepare(&mut self, sample_rate: f32, max_block: usize, _channels: usize) {
        unsafe { airwindows_set_sample_rate(self.effect.as_ptr(), sample_rate) };
        self.stereo.prepare(max_block);
        self.dry = [vec![0.0; max_block], vec![0.0; max_block]];
        self.input = self.dry.clone();
        for smoother in self.smooth.iter_mut() {
            smoother.prepare_with(sample_rate, 0.03);
            smoother.unprime();
        }
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        let mut targets = [0.0; MAX_PARAMS];
        for (i, target) in targets.iter_mut().enumerate().take(params.len()) {
            *target = params.get(i);
        }
        let mut stereo = std::mem::take(&mut self.stereo);
        stereo.run(audio, |left, right| self.run(left, right, &targets));
        self.stereo = stereo;
    }

    // No reset: Airwindows effects have none (their tails fade out on their own), and making a new
    // one would allocate on the audio thread.
}

pub fn create(id: &str) -> Option<Box<dyn Plugin>> {
    EFFECTS.iter().find(|spec| spec.info.id == id).map(|spec| Box::new(Airwindows::new(spec)) as Box<dyn Plugin>)
}

pub fn ids() -> impl Iterator<Item = &'static str> {
    EFFECTS.iter().map(|spec| spec.info.id)
}

const MIX: ParamInfo = ParamInfo::new("mix", "Mix", 0.0, 100.0, 100.0, "%").help("Dry/wet: 100% on a send or for the full effect; lower blends the untouched signal back in (parallel).");
const SEND_MIX: ParamInfo = ParamInfo::new("mix", "Mix", 0.0, 100.0, 100.0, "%").help("Dry/wet: 100% on a send (the mixer blends the return); 15-30% when used as an insert.");

pub static EFFECTS: [Spec; 13] = [
    // ---------- dynamics ----------
    Spec {
        class: c"ButterComp2",
        info: PluginInfo {
            id: "aw-buttercomp2",
            name: "Airwindows ButterComp2",
            category: "dynamics",
            description: "Very gentle 'bi-polar' glue compressor with no settings to fuss over: evens out the body of a sound without pumping.",
            tags: &["glue", "drum bus", "mix bus", "vocal bus", "parallel compression", "gentle compression", "acoustic", "warm", "airwindows"],
            notes: "Chris Johnson's ButterComp2: four gentle compressors in parallel, each half of the waveform compressed on its own. It evens out the bulk of a sound rather than grabbing peaks, so it glues without audible pumping and softens harsh treble slightly. There is no threshold or ratio: Compress alone sets how much. Pick it over the Bus Compressor for warmth and glue when you don't need exact control or a meter; pick the Bus Compressor when you need a known ratio and gain reduction readout. Drum bus: Compress 40-55% with Mix 50-60% for parallel punch. Vocal or band bus: 20-30%. It has no gain-reduction meter, so judge by ear and by bypassing at matched level (Output). Pushed hard it lifts room noise, so be careful on open, quiet mics.",
            source: "Airwindows ButterComp2 by Chris Johnson (MIT), compiled in unchanged from vendor/airwindows; adaptation layer by Paul Walker (MIT).",
            params: &[
                ParamInfo::new("compress", "Compress", 0.0, 100.0, 25.0, "%").help("How much it compresses: 15-30% glue, 40-60% obvious density. It gets louder as you raise it: bring Output down to compare."),
                ParamInfo::new("output", "Output", 0.0, 200.0, 100.0, "%").help("Level after compression: 100% is unity."),
                MIX,
            ],
            presets: &[
                Preset { name: "Gentle glue", description: "A touch of glue on a band or vocal bus", values: &[("compress", 20.0), ("output", 100.0), ("mix", 100.0)] },
                Preset { name: "Drum bus parallel", description: "Dense, punchy drums blended with the dry kit", values: &[("compress", 50.0), ("output", 90.0), ("mix", 55.0)] },
                Preset { name: "Vocal smoother", description: "Evens out a lead vocal without grabbing it", values: &[("compress", 30.0), ("output", 95.0), ("mix", 80.0)] },
                Preset { name: "Acoustic", description: "Acoustic guitar or piano: steadier, still natural", values: &[("compress", 25.0), ("output", 100.0), ("mix", 70.0)] },
            ],
        },
        drives: &[Drive::Control(0, percent), Drive::Control(1, |v| v / 200.0), Drive::Mix],
        pinned: &[(2, 1.0)],
    },
    Spec {
        class: c"Pressure5",
        info: PluginInfo {
            id: "aw-pressure5",
            name: "Airwindows Pressure5",
            category: "dynamics",
            description: "Characterful bus compressor with a very wide speed range and a built-in soft safety clipper.",
            tags: &["mix bus", "drum bus", "density", "aggressive compression", "rock", "punch", "bus clipper", "airwindows"],
            notes: "Pressure5 is a compressor for buses and the whole mix: Pressure sets how hard it works, Speed runs from slow and smooth to very fast and dense (fast is a distorted, squashed sound), Mewiness shapes how the ratio engages (higher squishes more), and Paw/Claw decides whether spiky transients get squashed (Paw) or let through (Claw). Its output stage can boost into a built-in hard clipper (ClipOnly2), so it can also be the last thing on a stream or recording feed. Rock drum bus: Pressure 40%, Speed 30%. Mix bus: Pressure 15-25%, slow Speed. For a cleaner, measurable result use the Bus Compressor; for a gentler glue, ButterComp2. Keep Output at 0 dB or below unless you want the clipper to act.",
            source: "Airwindows Pressure5 by Chris Johnson (MIT), compiled in unchanged from vendor/airwindows; adaptation layer by Paul Walker (MIT).",
            params: &[
                ParamInfo::new("pressure", "Pressure", 0.0, 100.0, 25.0, "%").help("How hard it compresses (its threshold): 15-25% on a mix, 30-50% on drums."),
                ParamInfo::new("speed", "Speed", 0.0, 100.0, 25.0, "%").help("Attack and release together: low is slow and smooth, high is fast and dense (distorts above about 70%)."),
                ParamInfo::new("mewiness", "Mewiness", 0.0, 100.0, 100.0, "%").help("How the ratio engages: higher squishes more and can 'invert' dynamics; lower is gentler."),
                ParamInfo::new("pawClaw", "Paw/Claw", -100.0, 100.0, 0.0, "%").help("Transients: below 0 (Paw) squashes spikes more, above 0 (Claw) lets them through. Subtle."),
                ParamInfo::new("output", "Output", -24.0, 12.0, 0.0, "dB").help("Level after compression; above 0 dB it drives the built-in clipper."),
                MIX,
            ],
            presets: &[
                Preset { name: "Mix bus", description: "Gentle control of the whole mix", values: &[("pressure", 18.0), ("speed", 15.0), ("mewiness", 70.0), ("output", 0.0), ("mix", 100.0)] },
                Preset { name: "Rock drums", description: "Dense, driven drum bus", values: &[("pressure", 45.0), ("speed", 35.0), ("mewiness", 100.0), ("pawClaw", 30.0), ("output", -1.0), ("mix", 80.0)] },
                Preset { name: "Stream master", description: "Last stage of a stream feed: dense, with the clipper as a safety", values: &[("pressure", 30.0), ("speed", 20.0), ("mewiness", 80.0), ("output", 2.0), ("mix", 100.0)] },
            ],
        },
        drives: &[
            Drive::Control(0, percent),
            Drive::Control(1, percent),
            Drive::Control(2, percent),
            Drive::Control(3, bipolar),
            Drive::Control(4, |db| 0.5 * 10f32.powf(db / 40.0)),
            Drive::Mix,
        ],
        pinned: &[(5, 1.0)],
    },
    Spec {
        class: c"DeBess",
        info: PluginInfo {
            id: "aw-debess",
            name: "Airwindows DeBess",
            category: "dynamics",
            description: "De-esser that finds esses by how the waveform moves, not just their frequency, so cymbals and bright consonants are left alone.",
            tags: &["sibilance", "lead vocal", "esses", "harsh vocal", "podcast", "speech", "condenser mic", "airwindows"],
            notes: "DeBess detects esses by comparing samples over a window (Sharp) rather than with a band filter, so it rejects bright non-ess sound such as cymbal bleed and only ducks and darkens the esses. It wants bright, crisp esses to work: it suits condenser vocal mics and close speech. With dull dynamic stage mics (SM58) it may not engage: use the De-esser (frequency-based) instead. Start: Intensity 50%, Sharp 50%, Depth 50%, Filter 50%, then raise Intensity until the esses soften. Set Listen to 'Esses only' briefly to hear exactly what it removes, and back to Off. Use Filter to darken the esses rather than only ducking them.",
            source: "Airwindows DeBess by Chris Johnson (MIT), compiled in unchanged from vendor/airwindows; adaptation layer by Paul Walker (MIT).",
            params: &[
                ParamInfo::new("intensity", "Intensity", 0.0, 100.0, 50.0, "%").help("How readily it decides a sound is an ess: raise it until the esses soften (very steep above 70%)."),
                ParamInfo::new("sharp", "Sharp", 0.0, 100.0, 50.0, "%").help("How long a window it looks at: higher isolates esses more precisely; low behaves like the older DeEss."),
                ParamInfo::new("depth", "Depth", 0.0, 100.0, 50.0, "%").help("How much an ess is turned down."),
                ParamInfo::new("filter", "Filter", 0.0, 100.0, 50.0, "%").help("How much an ess is darkened as well as ducked."),
                ParamInfo::choice("listen", "Listen", 0, &["Off", "Esses only"]).help("Esses only: hear what it takes out, to set it. Always back to Off for the show."),
                MIX,
            ],
            presets: &[
                Preset { name: "Lead vocal", description: "Condenser vocal: esses tamed, voice untouched", values: &[("intensity", 50.0), ("sharp", 50.0), ("depth", 50.0), ("filter", 50.0)] },
                Preset { name: "Strong esses", description: "A very sibilant singer or a bright mic", values: &[("intensity", 65.0), ("sharp", 60.0), ("depth", 30.0), ("filter", 70.0)] },
                Preset { name: "Speech", description: "Presenter, pastor or podcast mic", values: &[("intensity", 45.0), ("sharp", 40.0), ("depth", 55.0), ("filter", 50.0)] },
            ],
        },
        drives: &[Drive::Control(0, percent), Drive::Control(1, percent), Drive::Control(2, percent), Drive::Control(3, percent), Drive::Control(4, |v| if v >= 0.5 { 1.0 } else { 0.0 }), Drive::Mix],
        pinned: &[],
    },
    Spec {
        class: c"Point",
        info: PluginInfo {
            id: "aw-point",
            name: "Airwindows Point",
            category: "dynamics",
            description: "Transient designer: soften the front of drum hits to make them huge, or sharpen attacks and shorten sustain.",
            tags: &["transient shaper", "snare", "kick", "drums", "attack", "sustain", "punch", "cymbals", "airwindows"],
            notes: "Point changes the balance between the attack of a sound and what follows. Negative Point softens attacks (the front of a snare squashed to make it bigger, cymbals rounded); positive Point sharpens them and suppresses sustain, in a gatey way. Reaction Speed sets how quickly it responds. Chris Johnson's starting points: huge snare: Point -100%, Speed 17%; spotlight cymbal attacks while rounding the drums: Point -100%, Speed 14%; kick attack: Speed 30% and add positive Point carefully. Positive Point is capped at 60% here: beyond that it can run away and explode in level. Use it as an insert on a drum channel or the drum bus.",
            source: "Airwindows Point by Chris Johnson (MIT), compiled in unchanged from vendor/airwindows; adaptation layer by Paul Walker (MIT).",
            params: &[
                ParamInfo::new("trim", "Input trim", -12.0, 12.0, 0.0, "dB").help("Level into it."),
                ParamInfo::new("point", "Point", -100.0, 60.0, 0.0, "%").help("Negative softens attacks (bigger, rounder drums); positive sharpens attacks and shortens sustain. 0 does nothing."),
                ParamInfo::new("speed", "Reaction speed", 0.0, 100.0, 50.0, "%").help("How fast it reacts: 14-17% for snares and cymbals, around 30% for kick attack."),
                MIX,
            ],
            presets: &[
                Preset { name: "Huge snare", description: "Squashes the front of the snare so it sounds bigger", values: &[("point", -100.0), ("speed", 17.0)] },
                Preset { name: "Cymbal attacks", description: "Spotlights cymbal attacks while rounding the drums", values: &[("point", -100.0), ("speed", 14.0)] },
                Preset { name: "Kick attack", description: "More click, less boom and sustain on a kick", values: &[("point", 30.0), ("speed", 30.0)] },
                Preset { name: "Tame spiky drums", description: "Softer attacks for a small room or quiet service", values: &[("point", -50.0), ("speed", 25.0), ("mix", 70.0)] },
            ],
        },
        drives: &[Drive::Control(0, |db| (db + 12.0) / 24.0), Drive::Control(1, |v| (v * 0.01 + 1.0) * 0.5), Drive::Control(2, percent), Drive::Mix],
        pinned: &[],
    },
    // ---------- colour ----------
    Spec {
        class: c"Channel9",
        info: PluginInfo {
            id: "aw-channel9",
            name: "Airwindows Channel9",
            category: "color",
            description: "Console channel character: the general sense of a Neve, API or SSL desk (or a Teac or Mackie), as subtle drive and tone.",
            tags: &["console", "analog warmth", "vocal", "drums", "bus", "neve", "ssl", "api", "airwindows"],
            notes: "Channel9 gives a digital channel the feel of a classic console: a subtle fattening drive, the desk's high-frequency rolloff and low-end shaping, with no noise or hum. Neve is the most extended and warm, SSL tighter with more sparkle, API in between; Teac and Mackie are cheap-mixer flavours that grind harder. Drive 0-50% stays subtle, 100% is clearly driven, up to 200%. Put it on vocals, drums or buses for an 'analog' sound; for obvious tape character use ToTape8, for tube warmth Tube2. It is a colour, not a fix: A/B at matched level (Output) to be sure it helps.",
            source: "Airwindows Channel9 by Chris Johnson (MIT), compiled in unchanged from vendor/airwindows; adaptation layer by Paul Walker (MIT).",
            params: &[
                ParamInfo::choice("console", "Console", 0, &["Neve", "API", "SSL", "Teac", "Mackie"]).help("Which console's character: Neve warm and extended, API punchy, SSL tight and bright; Teac and Mackie grittier."),
                ParamInfo::new("drive", "Drive", 0.0, 200.0, 30.0, "%").help("How hard the channel is driven: 0-50% subtle, 100% clearly driven."),
                ParamInfo::new("output", "Output", 0.0, 100.0, 100.0, "%").help("Level out: 100% is unity."),
                MIX,
            ],
            presets: &[
                Preset { name: "Neve vocal", description: "Warm, rounded lead vocal", values: &[("console", 0.0), ("drive", 40.0)] },
                Preset { name: "SSL drums", description: "Tight, bright, punchy drums", values: &[("console", 2.0), ("drive", 60.0)] },
                Preset { name: "API bus", description: "Punchy band or mix bus", values: &[("console", 1.0), ("drive", 30.0)] },
                Preset { name: "Gritty keys", description: "Cheap-mixer grit on synths and keys", values: &[("console", 4.0), ("drive", 100.0), ("output", 85.0)] },
            ],
        },
        drives: &[Drive::Control(0, |i| (i + 0.5) / 5.0), Drive::Control(1, |v| v / 200.0), Drive::Control(2, percent), Drive::Mix],
        pinned: &[],
    },
    Spec {
        class: c"ToTape8",
        info: PluginInfo {
            id: "aw-totape8",
            name: "Airwindows ToTape8",
            category: "color",
            description: "Tape machine: saturation that compresses cleanly, head bump, flutter and the 'Dubly' tone, with a safety clipper at the end.",
            tags: &["tape", "warmth", "drum bus", "mix bus", "vintage", "glue", "seventies", "airwindows"],
            notes: "ToTape8 is Airwindows' tape emulation: gain-staged saturation that cancels its own harshest harmonics (the way real tape acts as a clean level compressor), a head bump in the lows, flutter, and a noise-reduction-style tone ('Dubly') shaped by Tilt and Shape. Input sets how hard the tape is hit; Output sets level before a safety clipper (keep Output near or below 100% if you don't want it). Tilt near the middle is musical, high is the bright 'Dubly encode trick', low is dark; Shape moves the mids between searing and dark, vibey seventies. Use it for a warm, glued drum bus or mix bus. Flutter adds wobble: keep it low on pitched sources. The built-in Saturator is cleaner and oversampled; ToTape8 has more vintage character.",
            source: "Airwindows ToTape8 by Chris Johnson (MIT), compiled in unchanged from vendor/airwindows; adaptation layer by Paul Walker (MIT).",
            params: &[
                ParamInfo::new("input", "Input", 0.0, 100.0, 50.0, "%").help("How hard the tape is hit: more is more saturated and compressed."),
                ParamInfo::new("tilt", "Tilt", -100.0, 100.0, 0.0, "%").help("Tone of the noise-reduction stage: 0 neutral, up brighter (encode trick), down darker."),
                ParamInfo::new("shape", "Shape", -100.0, 100.0, 0.0, "%").help("Mids: up more searing and lively, down darker and vibey."),
                ParamInfo::new("flutter", "Flutter", 0.0, 100.0, 50.0, "%").help("Pitch wobble of the tape: keep below 30% on vocals and keys."),
                ParamInfo::new("flutterSpeed", "Flutter speed", 0.0, 100.0, 50.0, "%").help("How fast the flutter wobbles."),
                ParamInfo::new("bias", "Bias", -100.0, 100.0, 0.0, "%").help("Tape bias: down is brighter and grittier, up is darker and smoother."),
                ParamInfo::new("headBump", "Head bump", 0.0, 100.0, 50.0, "%").help("How much low-end lift the tape head adds."),
                ParamInfo::new("headFreq", "Head bump freq", 25.0, 200.0, 68.75, "Hz").help("Where the head bump sits: 50-80 Hz for kick and bass weight."),
                ParamInfo::new("output", "Output", 0.0, 100.0, 50.0, "%").help("Level before the safety clipper: 50% is about unity; lower to keep the clipper out."),
                MIX,
            ],
            presets: &[
                Preset { name: "Warm drum bus", description: "Glued, warm drums with weight", values: &[("input", 60.0), ("flutter", 10.0), ("headBump", 60.0), ("headFreq", 60.0), ("output", 45.0)] },
                Preset { name: "Mix bus tape", description: "Subtle tape glue on the whole mix", values: &[("input", 45.0), ("flutter", 5.0), ("headBump", 40.0), ("output", 50.0)] },
                Preset { name: "Seventies vocal", description: "Dark, vibey vocal tone", values: &[("input", 55.0), ("shape", -40.0), ("tilt", -20.0), ("flutter", 15.0), ("output", 48.0), ("mix", 70.0)] },
                Preset { name: "Lo-fi wobble", description: "Obvious tape wobble as an effect", values: &[("input", 70.0), ("flutter", 80.0), ("flutterSpeed", 30.0), ("output", 42.0)] },
            ],
        },
        drives: &[
            Drive::Control(0, percent),
            Drive::Control(1, bipolar),
            Drive::Control(2, bipolar),
            Drive::Control(3, percent),
            Drive::Control(4, percent),
            Drive::Control(5, bipolar),
            Drive::Control(6, percent),
            Drive::Control(7, |hz| ((hz - 25.0) / 175.0).max(0.0).sqrt()),
            Drive::Control(8, percent),
            Drive::Mix,
        ],
        pinned: &[],
    },
    Spec {
        class: c"Tube2",
        info: PluginInfo {
            id: "aw-tube2",
            name: "Airwindows Tube2",
            category: "color",
            description: "Tube saturation: soft, rich second-harmonic warmth that tops out cleanly at 0 dB.",
            tags: &["tube", "warmth", "vocal", "bass", "keys", "saturation", "fat", "airwindows"],
            notes: "Tube2 is a tube stage: more Tube means softer, more saturated distortion with the second harmonics tubes are loved for; less means more linear. Input at 50% is close to level-matched. It is designed to top out at exactly 0 dB, so it also works as a soft safety clipper. Use it to fatten a thin vocal, bass DI or electric piano (Tube 30-50%), or as an obvious effect (Tube 80%+). No oversampling: on very bright sources at high drive the built-in Saturator (oversampled) is cleaner. Pair with Channel9 for a full 'analog channel' sound.",
            source: "Airwindows Tube2 by Chris Johnson (MIT), compiled in unchanged from vendor/airwindows; adaptation layer by Paul Walker (MIT).",
            params: &[
                ParamInfo::new("input", "Input", 0.0, 100.0, 50.0, "%").help("Level into the tube: 50% is about level-matched; more drives harder."),
                ParamInfo::new("tube", "Tube", 0.0, 100.0, 40.0, "%").help("How tube-like: more is softer and more saturated, less is more linear."),
                MIX,
            ],
            presets: &[
                Preset { name: "Warm vocal", description: "Fattens a thin lead vocal", values: &[("input", 50.0), ("tube", 35.0), ("mix", 100.0)] },
                Preset { name: "Bass DI", description: "A thin bass guitar DI, rounder and fuller", values: &[("input", 55.0), ("tube", 50.0)] },
                Preset { name: "Driven keys", description: "Obvious tube grit on electric piano or organ", values: &[("input", 70.0), ("tube", 80.0), ("mix", 80.0)] },
            ],
        },
        drives: &[Drive::Control(0, percent), Drive::Control(1, percent), Drive::Mix],
        pinned: &[],
    },
    // ---------- EQ ----------
    Spec {
        class: c"Air4",
        info: PluginInfo {
            id: "aw-air4",
            name: "Airwindows Air4",
            category: "eq",
            description: "'Air' EQ: lifts only the airy top of a sound, with a limiter on harsh treble spikes so the boost doesn't turn brittle.",
            tags: &["air", "brightness", "lead vocal", "acoustic", "overheads", "presence", "de-harsh", "airwindows"],
            notes: "Air4 boosts or cuts only the airy, very high part of a sound (Air) against everything else (Gnd, which also works as a level). Its DarkF and Ratio controls limit the sharpest treble slews, so you can add brightness without the brittle, 'too close to the ear' harshness digital treble boosts give. Lead vocal air: Air 120-140%. To keep a bright source smooth: DarkF about 50% and Ratio 100%, then back Ratio off until the brightness comes back as much as you want. Use it after compression. For broad tone shaping use Baxandall2; for problem frequencies the mixer's own EQ.",
            source: "Airwindows Air4 by Chris Johnson (MIT), compiled in unchanged from vendor/airwindows; adaptation layer by Paul Walker (MIT).",
            params: &[
                ParamInfo::new("air", "Air", 0.0, 200.0, 100.0, "%").help("The airy top: 100% unchanged, above boosts (steeply past 150%), below cuts."),
                ParamInfo::new("ground", "Ground", 0.0, 200.0, 100.0, "%").help("Everything below the air: 100% unchanged; use it to rebalance level."),
                ParamInfo::new("darkF", "DarkF", 0.0, 100.0, 52.0, "%").help("Limit on treble slews (lower is darker and stricter). Only acts with Ratio above 0."),
                ParamInfo::new("ratio", "Ratio", 0.0, 100.0, 0.0, "%").help("How much of the DarkF limiting is used: 0 off, 100% full."),
                MIX,
            ],
            presets: &[
                Preset { name: "Vocal air", description: "Open, airy lead vocal", values: &[("air", 130.0), ("ground", 100.0), ("darkF", 55.0), ("ratio", 50.0)] },
                Preset { name: "Smooth highs", description: "Tames brittle digital treble on a bright source", values: &[("air", 100.0), ("darkF", 48.0), ("ratio", 100.0)] },
                Preset { name: "Acoustic sparkle", description: "Acoustic guitar or overheads: more air, no harshness", values: &[("air", 125.0), ("darkF", 52.0), ("ratio", 70.0)] },
            ],
        },
        drives: &[Drive::Control(0, |v| v / 200.0), Drive::Control(1, |v| v / 200.0), Drive::Control(2, percent), Drive::Control(3, percent), Drive::Mix],
        pinned: &[],
    },
    Spec {
        class: c"Baxandall2",
        info: PluginInfo {
            id: "aw-baxandall2",
            name: "Airwindows Baxandall2",
            category: "eq",
            description: "Broad bass and treble tone controls (Baxandall): natural tilts at small settings, big shelves when cranked.",
            tags: &["tone", "tilt eq", "bass", "treble", "warmth", "brightness", "broad eq", "airwindows"],
            notes: "Baxandall2 is a two-knob tone control like a hi-fi's: gentle, broad slopes that sound natural at small settings, sweeping into strong boosts and cuts (up to ±24 dB) when turned far. Use it for broad strokes: brighten a dull vocal (Treble +2 to +4 dB), take mud off a bus (Bass -2 dB), or tilt a whole mix. A track carrying the highs rarely needs full bass too, so cut as readily as you boost. For narrow problem frequencies use the mixer's parametric EQ; for only the airy top, Air4.",
            source: "Airwindows Baxandall2 by Chris Johnson (MIT), compiled in unchanged from vendor/airwindows; adaptation layer by Paul Walker (MIT).",
            params: &[
                ParamInfo::new("treble", "Treble", -24.0, 24.0, 0.0, "dB").help("Broad treble shelf: ±2-4 dB for natural changes."),
                ParamInfo::new("bass", "Bass", -24.0, 24.0, 0.0, "dB").help("Broad bass shelf: ±2-4 dB for natural changes."),
                MIX,
            ],
            presets: &[
                Preset { name: "Brighter vocal", description: "A dull vocal or mic, opened up", values: &[("treble", 3.0), ("bass", -1.0)] },
                Preset { name: "Less mud", description: "Clears the low mids and lows of a bus", values: &[("treble", 0.0), ("bass", -3.0)] },
                Preset { name: "Warm tilt", description: "Darker, warmer tone for a harsh source", values: &[("treble", -3.0), ("bass", 2.0)] },
            ],
        },
        drives: &[Drive::Control(0, |db| (db + 24.0) / 48.0), Drive::Control(1, |db| (db + 24.0) / 48.0), Drive::Mix],
        pinned: &[],
    },
    // ---------- reverbs ----------
    Spec {
        class: c"kPlateD",
        info: PluginInfo {
            id: "aw-kplated",
            name: "Airwindows kPlateD",
            category: "reverb",
            description: "All-tube studio plate, in the spirit of the famous plates atop Abbey Road: dense, smooth and vintage.",
            tags: &["plate", "lead vocal", "vintage", "snare", "ballad", "warm reverb", "sixties", "airwindows"],
            notes: "kPlateD is the 'all-tube' one of Airwindows' studio-plate set: a dense, smooth plate with vintage warmth, a contrast to the cleaner built-in Vocal Plate. Use it on a send for lead vocals and snare when you want a classic record sound. Damping sets the decay's brightness and length (higher is darker and shorter), Low Cut keeps the lows out of it, Predelay (up to 500 ms) separates the voice from the reverb (20-60 ms for vocals). Mix 100% on a send. The Vocal Plate has an exact decay time and is lighter on CPU; choose kPlateD for character.",
            source: "Airwindows kPlateD by Chris Johnson (MIT), compiled in unchanged from vendor/airwindows; adaptation layer by Paul Walker (MIT).",
            params: &[
                ParamInfo::new("inputPad", "Input pad", 0.0, 100.0, 100.0, "%").help("Level into the plate: lower if it sounds congested on loud sources."),
                ParamInfo::new("damping", "Damping", 0.0, 10.0, 5.0, "").help("Higher is darker and shorter, lower is brighter and longer."),
                ParamInfo::new("lowCut", "Low cut", 0.0, 3.0, 3.0, "").help("How much low end reaches the plate: lower cuts more (0-1 for vocals in a boomy room)."),
                ParamInfo::new("predelay", "Pre-delay", 0.0, 500.0, 0.0, "ms").help("Gap before the reverb: 20-60 ms keeps a vocal clear in front."),
                SEND_MIX,
            ],
            presets: &[
                Preset { name: "Vintage vocal", description: "Classic record plate on a lead vocal", values: &[("damping", 5.0), ("lowCut", 2.0), ("predelay", 40.0)] },
                Preset { name: "Snare plate", description: "Short, bright plate on the snare", values: &[("damping", 7.0), ("lowCut", 1.5), ("predelay", 10.0)] },
                Preset { name: "Long ballad", description: "Longer, brighter plate for slow songs", values: &[("damping", 3.0), ("lowCut", 2.0), ("predelay", 60.0)] },
            ],
        },
        drives: &[Drive::Control(0, percent), Drive::Control(1, |v| v / 10.0), Drive::Control(2, |v| v / 3.0), Drive::Control(3, |ms| (ms / 500.0).max(0.0).sqrt()), Drive::Mix],
        pinned: &[(4, 1.0)],
    },
    Spec {
        class: c"Galactic3",
        info: PluginInfo {
            id: "aw-galactic3",
            name: "Airwindows Galactic3",
            category: "reverb",
            description: "Huge, wide, near-infinite ambient reverb: pads, ambient worship, swells and special moments.",
            tags: &["ambient", "huge reverb", "pads", "worship", "swells", "infinite", "synth", "airwindows"],
            notes: "Galactic3 makes enormous, wide spaces that can sustain almost forever: the go-to for ambient pads, worship swells, intros and transitions. Replace sets how much new sound replaces the space (low = sustains forever, high = more normal decay); Brightness shapes it in and out; Detune adds chorusing width; Bigness is the size (changing it live makes crashing noises, so set it before the song); Derez darkens and enlarges further. On a send at 100% Mix. Use it for effect, not a natural room: for a realistic hall use the Hall. Watch the level when Replace is low: the tail builds up.",
            source: "Airwindows Galactic3 by Chris Johnson (MIT), compiled in unchanged from vendor/airwindows; adaptation layer by Paul Walker (MIT).",
            params: &[
                ParamInfo::new("replace", "Replace", 0.0, 100.0, 50.0, "%").help("How much new sound replaces the space: low sustains almost forever, high decays like a normal reverb."),
                ParamInfo::new("brightness", "Brightness", 0.0, 100.0, 50.0, "%").help("Tone going in and out of the space."),
                ParamInfo::new("detune", "Detune", 0.0, 100.0, 50.0, "%").help("Chorus-like pitch drift for width: 20-50% for pads."),
                ParamInfo::new("derez", "Derez", 0.0, 100.0, 100.0, "%").help("Lower undersamples the space: darker, grainier and bigger. 100% is clean."),
                ParamInfo::new("bigness", "Bigness", 0.0, 100.0, 100.0, "%").help("Size of the space. Set it before the song: changing it during one makes crashing noises."),
                SEND_MIX,
            ],
            presets: &[
                Preset { name: "Ambient pad", description: "Endless wash behind pads and keys", values: &[("replace", 30.0), ("brightness", 45.0), ("detune", 40.0), ("bigness", 100.0)] },
                Preset { name: "Worship swell", description: "Huge space for swells and quiet moments", values: &[("replace", 45.0), ("brightness", 50.0), ("detune", 25.0), ("bigness", 90.0)] },
                Preset { name: "Big vocal moment", description: "A vast, still musical tail on a vocal send", values: &[("replace", 65.0), ("brightness", 55.0), ("detune", 15.0), ("bigness", 70.0)] },
            ],
        },
        drives: &[Drive::Control(0, percent), Drive::Control(1, percent), Drive::Control(2, percent), Drive::Control(3, percent), Drive::Control(4, percent), Drive::Mix],
        pinned: &[(5, 1.0)],
    },
    Spec {
        class: c"Verbity2",
        info: PluginInfo {
            id: "aw-verbity2",
            name: "Airwindows Verbity2",
            category: "reverb",
            description: "Deep, natural room-to-hall reverb that blooms across the stereo field; Mulch makes it a wooden room, not a stone one.",
            tags: &["hall", "room", "natural reverb", "choir", "strings", "piano", "ambience", "airwindows"],
            notes: "Verbity2 is a dense feedforward Householder reverb: short settings act as ambience around each sound where it sits, longer ones bloom across the stereo field and back, a big natural room picture behind the band. Mulch is a 'naturalness' control: higher darkens the tail and absorbs the thunderous lows, like a room of wood and plaster rather than stone. Room size and Sustain set the space and decay. Good on choir, strings, piano and as a general mix reverb on a send. The built-in Hall has an exact decay time; Verbity2 is the more organic-sounding alternative.",
            source: "Airwindows Verbity2 by Chris Johnson (MIT), compiled in unchanged from vendor/airwindows; adaptation layer by Paul Walker (MIT).",
            params: &[
                ParamInfo::new("size", "Room size", 0.0, 100.0, 50.0, "%").help("Size of the space."),
                ParamInfo::new("sustain", "Sustain", 0.0, 100.0, 50.0, "%").help("How long the tail lasts: 0 is ambience only."),
                ParamInfo::new("mulch", "Mulch", 0.0, 100.0, 50.0, "%").help("Higher darkens the tail and soaks up booming lows, like a wooden room."),
                SEND_MIX,
            ],
            presets: &[
                Preset { name: "Natural hall", description: "General mix reverb behind the band", values: &[("size", 60.0), ("sustain", 55.0), ("mulch", 55.0)] },
                Preset { name: "Choir and strings", description: "Big, warm space for choir, strings, piano", values: &[("size", 75.0), ("sustain", 65.0), ("mulch", 60.0)] },
                Preset { name: "Ambience", description: "Just space around a dry source, no obvious tail", values: &[("size", 35.0), ("sustain", 10.0), ("mulch", 50.0)] },
            ],
        },
        drives: &[Drive::Control(0, percent), Drive::Control(1, percent), Drive::Control(2, percent), Drive::Mix],
        pinned: &[(3, 1.0)],
    },
    // ---------- modulation ----------
    Spec {
        class: c"Doublelay",
        info: PluginInfo {
            id: "aw-doublelay",
            name: "Airwindows Doublelay",
            category: "modulation",
            description: "Pitch-shifted stereo doubler with its own delay per side and feedback: thickening, 'echojam' or wide trails.",
            tags: &["doubler", "vocal", "width", "thicken", "echo", "pitch shift", "guitar", "airwindows"],
            notes: "Doublelay starts from a stereo doubler (left and right shifted slightly in pitch, in opposite directions) and gives each side its own delay and a feedback that keeps shifting the repeats. With short delays and no feedback it thickens a vocal or guitar (Detune 10-20%, delays 10-30 ms, Mix 30-40%); with long, unequal delays it's a stereo echo whose repeats are also pitch-shifted ('echojam'); with feedback it trails off into colourful smears. It fills space without the wash of a reverb. For natural, random double-tracking use the Chorus / Doubler; Doublelay is more obviously 'produced'. Check mono compatibility if the PA is mono.",
            source: "Airwindows Doublelay by Chris Johnson (MIT), compiled in unchanged from vendor/airwindows; adaptation layer by Paul Walker (MIT).",
            params: &[
                ParamInfo::new("detune", "Detune", -100.0, 100.0, -60.0, "%").help("Pitch shift of the doubled voices (opposite on each side): ±10-20% for thickening, more for an effect."),
                ParamInfo::new("delayL", "Delay L", 0.0, 1000.0, 100.0, "ms").help("Left delay: 10-30 ms to thicken, longer for echoes."),
                ParamInfo::new("delayR", "Delay R", 0.0, 1000.0, 200.0, "ms").help("Right delay: different from the left for width."),
                ParamInfo::new("feedback", "Feedback", 0.0, 100.0, 0.0, "%").help("Repeats, each shifted further: above 70% they trail on and on."),
                ParamInfo::new("mix", "Mix", 0.0, 100.0, 60.0, "%").help("Dry/wet: 30-40% to thicken as an insert, 100% on a send."),
            ],
            presets: &[
                Preset { name: "Vocal thickener", description: "A subtle doubled lead or backing vocal", values: &[("detune", -15.0), ("delayL", 15.0), ("delayR", 25.0), ("feedback", 0.0), ("mix", 35.0)] },
                Preset { name: "Wide guitar", description: "Wide, doubled rhythm guitar", values: &[("detune", 20.0), ("delayL", 20.0), ("delayR", 35.0), ("feedback", 0.0), ("mix", 45.0)] },
                Preset { name: "Echojam", description: "Pitch-shifted stereo echoes as an effect", values: &[("detune", -40.0), ("delayL", 250.0), ("delayR", 375.0), ("feedback", 40.0), ("mix", 40.0)] },
            ],
        },
        drives: &[Drive::Control(0, |v| (v * 0.01 + 1.0) * 0.5), Drive::Control(1, |ms| ms / 1000.0), Drive::Control(2, |ms| ms / 1000.0), Drive::Control(3, percent), Drive::Mix],
        pinned: &[(4, 1.0)],
    },
];
