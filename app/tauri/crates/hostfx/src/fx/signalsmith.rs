//! Signalsmith Audio's effects (MIT), compiled from vendor/signalsmith and wrapped as host effects:
//! a parametric EQ on the DSP library's matched biquads, the Basics dynamics (compressor, expander,
//! gate with lookahead), a true-peak limiter (the Basics limiter at 4x), and the Basics reverb.
//!
//! Each effect describes its own parameters (`signalsmith_param_info`, read from the effect's
//! `state()`), in the units it shows: dB, Hz, ms, %. Their list is read once per effect and kept for
//! the life of the app. The library smooths every parameter change itself (20 ms fades). The wrapper
//! adds a gain-reduction meter to the dynamics and the limiter.

use crate::plugin::{AudioBlock, ParamInfo, Params, Plugin, PluginInfo, Preset};
use std::ffi::{c_char, c_double, c_int, c_void, CStr};
use std::ptr::NonNull;
use std::sync::OnceLock;

extern "C" {
    fn signalsmith_create(name: *const c_char) -> *mut c_void;
    fn signalsmith_destroy(effect: *mut c_void);
    fn signalsmith_param_count(effect: *mut c_void) -> c_int;
    #[allow(clippy::too_many_arguments)]
    fn signalsmith_param_info(
        effect: *mut c_void,
        i: c_int,
        id: *mut *const c_char,
        name: *mut *const c_char,
        help: *mut *const c_char,
        unit: *mut *const c_char,
        labels: *mut *const c_char,
        low: *mut c_double,
        default: *mut c_double,
        high: *mut c_double,
        steps: *mut c_int,
    );
    fn signalsmith_set(effect: *mut c_void, i: c_int, value: c_double);
    fn signalsmith_configure(effect: *mut c_void, sample_rate: c_double, max_block: c_int, channels: c_int, keys: c_int) -> c_int;
    fn signalsmith_reset(effect: *mut c_void);
    fn signalsmith_process(effect: *mut c_void, inputs: *mut *mut f32, outputs: *mut *mut f32, frames: c_int);
    fn signalsmith_latency(effect: *mut c_void) -> c_int;
}

struct Spec {
    id: &'static str,
    /// The effect's name in `shim.cpp`.
    class: &'static CStr,
    name: &'static str,
    category: &'static str,
    description: &'static str,
    tags: &'static [&'static str],
    notes: &'static str,
    presets: &'static [Preset],
    /// Adds a "reduction" meter (dB the effect took off over the last block).
    reduction: bool,
    /// Can be keyed from another signal (the library's aux input).
    keyable: bool,
}

const SOURCE: &str = "Signalsmith Audio (Geraint Luff), MIT: the Basics effects and the DSP library, compiled in unchanged (vendor/signalsmith); the C shim is ours.";

static SPECS: [Spec; 4] = [
    Spec {
        id: "ss-eq",
        class: c"eq",
        name: "Parametric EQ",
        category: "eq",
        description: "Clean parametric EQ: high-pass (12 or 24 dB/oct), low shelf, three peaks, high shelf, in Hz, dB and Q.",
        tags: &["speech", "lead vocal", "backing vocal", "acoustic guitar", "room mic", "broadcast", "livestream", "high-pass", "clean"],
        notes: "Transparent, no colour, no latency. Signalsmith's biquads use Martin Vicanek's matched design for the peaks, so a boost near 10-16 kHz keeps its shape (no cramping). Typical broadcast speech: high-pass 100-150 Hz at 24 dB/oct, cut 250-400 Hz by 2-5 dB if boomy, +2-3 dB around 3 kHz for clarity, a gentle high shelf only if the mic is dull. Peaks at 0 dB do nothing.",
        presets: &[
            Preset { name: "Speech, close mic", description: "Lectern or headset voice: rumble and boom off, presence up", values: &[("hpfHz", 120.0), ("hpfSlope", 1.0), ("peak1.hz", 300.0), ("peak1.db", -3.0), ("peak1.q", 1.2), ("peak3.hz", 3200.0), ("peak3.db", 2.5), ("peak3.q", 1.0)] },
            Preset { name: "Vocal", description: "Sung lead or backing vocal", values: &[("hpfHz", 100.0), ("hpfSlope", 1.0), ("peak1.hz", 300.0), ("peak1.db", -2.0), ("peak1.q", 1.0), ("peak3.hz", 3500.0), ("peak3.db", 1.5), ("highShelf.hz", 10000.0), ("highShelf.db", 1.5)] },
            Preset { name: "Room mic", description: "Congregation or ambience mic: low end and mud off", values: &[("hpfHz", 150.0), ("hpfSlope", 1.0), ("peak1.hz", 250.0), ("peak1.db", -3.0), ("peak2.hz", 450.0), ("peak2.db", -2.0), ("peak2.q", 1.2), ("peak3.hz", 2400.0), ("peak3.db", 2.0)] },
        ],
        reduction: false,
        keyable: false,
    },
    Spec {
        id: "ss-dynamics",
        class: c"dynamics",
        name: "Dynamics",
        category: "dynamics",
        description: "Compressor, downward expander and gate in one, with soft knee, adaptive attack and optional lookahead.",
        tags: &["speech", "preacher", "rustle", "word tails", "expander", "gate", "compressor", "lead vocal", "room mic", "ducking"],
        notes: "Three stages on one gain: the compressor above its limit (ratio), the expander below its limit (ratio > 1 turns quiet parts down: word tails, rustle and room between phrases), and the gate below its limit (closes fully; hysteresis stops chatter; at its lowest, −80 dB, it never closes: what the effect measures has a −74 dB floor). The attack adapts to how sudden a rise is. Lookahead delays the audio by that much so the gain is ready before a peak: it adds latency, so set it before going on air. For a speech mic: expander limit just under the softest words (often −45 to −35 dB), ratio 2-4. Auto-gain adds back what the compressor takes off at −20 dB; turn it off to set make-up by hand.",
        presets: &[
            Preset { name: "Speech expander", description: "Quiets rustle and word tails between phrases", values: &[("compressor.invRatio", 1.0), ("compressor.autoGain", 0.0), ("expander.limitDb", -42.0), ("expander.ratio", 3.0), ("gate.limitDb", -80.0), ("kneeDb", 6.0), ("timing.attackMs", 5.0), ("timing.releaseMs", 120.0)] },
            Preset { name: "Speech compressor", description: "Steady spoken voice, with a gentle expander under it", values: &[("compressor.limitDb", -30.0), ("compressor.invRatio", 3.0), ("compressor.autoGain", 1.0), ("expander.limitDb", -48.0), ("expander.ratio", 2.0), ("kneeDb", 6.0), ("timing.attackMs", 10.0), ("timing.releaseMs", 150.0)] },
            Preset { name: "Vocal compressor", description: "Sung vocal held in front", values: &[("compressor.limitDb", -24.0), ("compressor.invRatio", 3.0), ("compressor.autoGain", 1.0), ("expander.limitDb", -55.0), ("expander.ratio", 1.5), ("kneeDb", 6.0), ("timing.attackMs", 8.0), ("timing.releaseMs", 120.0)] },
            Preset { name: "Bus glue", description: "Light compression on a group or the master", values: &[("compressor.limitDb", -18.0), ("compressor.invRatio", 2.0), ("compressor.autoGain", 0.0), ("expander.ratio", 1.0), ("kneeDb", 9.0), ("timing.attackMs", 20.0), ("timing.releaseMs", 200.0)] },
        ],
        reduction: true,
        keyable: true,
    },
    Spec {
        id: "ss-limiter",
        class: c"true-peak limiter",
        name: "True-peak limiter",
        category: "dynamics",
        description: "Lookahead limiter run at 4x the sample rate, so peaks between samples stay under the limit too (BS.1770 true peak).",
        tags: &["master", "livestream", "broadcast", "true peak", "ceiling", "safety", "loudness"],
        notes: "The last insert on the master of a broadcast or recording feed. The downsampling after the 4x stage can add a few hundredths of a dB, so a −1.2 dB limit keeps a stream at or under −1 dBTP (measured on a 40-minute service: −1.0 dB gave −0.98 dBTP). Attack is also its lookahead: 5-20 ms is transparent on speech and music; its latency is measured when it loads, so set the attack before going on air. Release adds to attack + hold. 'Double' smoothing is softer. Link 100 % keeps the stereo image steady.",
        presets: &[
            Preset { name: "Broadcast −1 dBTP", description: "Stream or recording master", values: &[("inputGain", 0.0), ("outputLimit", -1.2), ("attackMs", 10.0), ("holdMs", 5.0), ("releaseMs", 80.0), ("smoothingStages", 1.0), ("linkChannels", 100.0)] },
            Preset { name: "Safety", description: "Catches only the odd peak", values: &[("inputGain", 0.0), ("outputLimit", -1.0), ("attackMs", 5.0), ("holdMs", 0.0), ("releaseMs", 50.0), ("smoothingStages", 0.0), ("linkChannels", 100.0)] },
            Preset { name: "Dense stream", description: "A few dB louder and denser, still at −1 dBTP", values: &[("inputGain", 3.0), ("outputLimit", -1.0), ("attackMs", 10.0), ("holdMs", 10.0), ("releaseMs", 150.0), ("smoothingStages", 1.0), ("linkChannels", 100.0)] },
        ],
        reduction: true,
        keyable: false,
    },
    Spec {
        id: "ss-reverb",
        class: c"reverb",
        name: "Reverb",
        category: "reverb",
        description: "Modern feedback-delay-network reverb with early reflections, decay time (RT20), damping and filters.",
        tags: &["vocal", "speech", "broadcast", "livestream", "room", "hall", "send"],
        notes: "On an effects bus: set dry to 0 % and wet to 100 %, and send the channels to it. For a broadcast vocal: room 60-100 ms, RT20 800-1500 ms, low cut 150-250 Hz, high cut 6-9 kHz so it sits behind the voice. Speech wants little or none.",
        presets: &[
            Preset { name: "Vocal (send)", description: "A soft room for sung vocals on a send", values: &[("dry", -100.0), ("wet", 0.0), ("roomMs", 80.0), ("rt20", 1200.0), ("early", 100.0), ("lowCutHz", 200.0), ("highCutHz", 8000.0)] },
            Preset { name: "Small room (send)", description: "Short, close ambience", values: &[("dry", -100.0), ("wet", 0.0), ("roomMs", 40.0), ("rt20", 600.0), ("early", 150.0), ("lowCutHz", 200.0), ("highCutHz", 7000.0)] },
            Preset { name: "Hall (send)", description: "A longer, darker tail for slow songs", values: &[("dry", -100.0), ("wet", 0.0), ("roomMs", 100.0), ("rt20", 2200.0), ("early", 80.0), ("lowCutHz", 250.0), ("highCutHz", 6000.0)] },
        ],
        reduction: false,
        keyable: false,
    },
];

pub const IDS: [&str; 4] = ["ss-eq", "ss-dynamics", "ss-limiter", "ss-reverb"];

/// Added to what the dynamics measure so the gate never closes on silence (−74 dB): the library's gate can't be
/// switched off and closes under −80 dB, cutting a channel's room tone and word tails in and out (and a silent key
/// would mute what it ducks). It also bounds how deep the expander reaches. Only measured, never heard.
const KEY_FLOOR: f32 = 2e-4;

/// Each effect's description, read from the library once, and what to add to each parameter's
/// value before sending it (a choice is numbered from 0 here, from 1 in some of the library's).
static INFOS: [OnceLock<PluginInfo>; 4] = [OnceLock::new(), OnceLock::new(), OnceLock::new(), OnceLock::new()];
static OFFSETS: [OnceLock<Vec<f32>>; 4] = [OnceLock::new(), OnceLock::new(), OnceLock::new(), OnceLock::new()];

fn leak(s: &str) -> &'static str {
    Box::leak(s.to_owned().into_boxed_str())
}

fn text(p: *const c_char) -> String {
    if p.is_null() {
        return String::new();
    }
    unsafe { CStr::from_ptr(p) }.to_string_lossy().into_owned()
}

/// Help the vendored headers get wrong (they stay unchanged): by parameter id.
const HELP_FIXES: &[(&str, &str)] = &[("gate.hysteresis", "How far above its limit the level must rise to open the gate again once it closed: stops it chattering on a level near the limit.")];

fn describe(index: usize) -> &'static PluginInfo {
    INFOS[index].get_or_init(|| {
        let spec = &SPECS[index];
        let raw = unsafe { signalsmith_create(spec.class.as_ptr()) };
        assert!(!raw.is_null(), "{:?} is not in vendor/signalsmith/shim.cpp", spec.class);
        let count = unsafe { signalsmith_param_count(raw) };
        let mut params = Vec::new();
        let mut offsets = Vec::new();
        for i in 0..count {
            let (mut id, mut name, mut help, mut unit, mut labels) = (std::ptr::null(), std::ptr::null(), std::ptr::null(), std::ptr::null(), std::ptr::null());
            let (mut low, mut default, mut high, mut steps) = (0.0, 0.0, 0.0, 0);
            unsafe { signalsmith_param_info(raw, i, &mut id, &mut name, &mut help, &mut unit, &mut labels, &mut low, &mut default, &mut high, &mut steps) };
            let (id, name, help, unit, labels) = (text(id), text(name), text(help), text(unit), text(labels));
            let label = format!("{}{}", name[..1].to_uppercase(), &name[1..]);
            let help = HELP_FIXES.iter().find(|(fixed, _)| *fixed == id).map_or(leak(&help), |(_, help)| *help);
            let mut info = ParamInfo::new(leak(&id), leak(&label), low as f32, high as f32, default as f32, leak(unit.trim())).help(help);
            let mut offset = 0.0;
            if !labels.is_empty() {
                // Choices are numbered from 0 here; the library may start its steps elsewhere.
                let choices: Vec<&'static str> = labels.split('|').map(leak).collect();
                offset = low as f32;
                info = ParamInfo { min: 0.0, max: choices.len() as f32 - 1.0, default: default as f32 - offset, ..info };
                info.choices = Box::leak(choices.into_boxed_slice());
            }
            params.push(info);
            offsets.push(offset);
        }
        unsafe { signalsmith_destroy(raw) };
        if spec.reduction {
            params.push(ParamInfo::meter("reduction", "Reduction", 0.0, 40.0, "dB").help("Gain the effect took off over the last block, in dB."));
        }
        OFFSETS[index].get_or_init(|| offsets);
        PluginInfo {
            id: spec.id,
            name: spec.name,
            category: spec.category,
            description: spec.description,
            tags: spec.tags,
            notes: spec.notes,
            source: SOURCE,
            params: Box::leak(params.into_boxed_slice()),
            presets: spec.presets,
        }
    })
}

pub struct Signalsmith {
    index: usize,
    raw: NonNull<c_void>,
    info: &'static PluginInfo,
    offsets: &'static [f32],
    pointers: Vec<*mut f32>,
    channels: usize,
    sent: Vec<f32>,
    reduction: Option<usize>,
    /// The first block after `prepare`: its settings apply at once instead of fading in.
    fresh: bool,
    /// The key's channels (as many as the input's; none for an effect that takes no key).
    keys: usize,
    /// The longest block `prepare` sized the library's buffers for.
    max_block: usize,
    key_mix: Vec<f32>,
}

// The effect is only ever used by whoever owns the `Signalsmith`.
unsafe impl Send for Signalsmith {}

impl Signalsmith {
    fn new(index: usize) -> Self {
        let info = describe(index);
        let raw = NonNull::new(unsafe { signalsmith_create(SPECS[index].class.as_ptr()) }).expect("a Signalsmith effect");
        let reduction = info.params.iter().position(|p| p.meter);
        let offsets = OFFSETS[index].get().expect("described with the info").as_slice();
        Self { index, raw, info, offsets, pointers: Vec::new(), channels: 1, sent: vec![f32::NAN; info.params.len()], reduction, fresh: true, keys: 0, max_block: 0, key_mix: Vec::new() }
    }
}

impl Drop for Signalsmith {
    fn drop(&mut self) {
        unsafe { signalsmith_destroy(self.raw.as_ptr()) };
    }
}

pub fn create(id: &str) -> Option<Box<dyn Plugin>> {
    let index = SPECS.iter().position(|s| s.id == id)?;
    Some(Box::new(Signalsmith::new(index)))
}

impl Plugin for Signalsmith {
    fn info(&self) -> &'static PluginInfo {
        self.info
    }

    fn prepare(&mut self, sample_rate: f32, max_block: usize, channels: usize) {
        let channels = channels.max(1);
        self.channels = channels;
        // Keyable effects always measure through the key: their own input when nothing keys them.
        self.keys = if SPECS[self.index].keyable { channels } else { 0 };
        self.max_block = max_block;
        self.key_mix = vec![0.0; max_block * self.keys.max(1)];
        self.pointers = vec![std::ptr::null_mut(); channels + self.keys];
        unsafe { signalsmith_configure(self.raw.as_ptr(), sample_rate as f64, max_block as c_int, channels as c_int, self.keys as c_int) };
        // Values are sent again on the next block (a reconfigure keeps them, but be sure).
        self.sent.iter_mut().for_each(|v| *v = f32::NAN);
        self.fresh = true;
        let _ = self.index;
    }

    fn latency(&self) -> u32 {
        unsafe { signalsmith_latency(self.raw.as_ptr()) }.max(0) as u32
    }

    fn use_key(&mut self, _channels: usize) -> bool {
        // The library takes a key with as many channels as the input: `prepare` sizes it.
        SPECS[self.index].keyable
    }

    fn process_keyed(&mut self, audio: &mut AudioBlock, key: &AudioBlock, params: &Params) {
        if !self.fits(audio) {
            return;
        }
        if self.keys == 0 {
            return self.process(audio, params);
        }
        let frames = audio.frames();
        let stride = self.key_mix.len() / self.keys.max(1);
        for k in 0..self.keys {
            let out = &mut self.key_mix[k * stride..k * stride + frames];
            if self.keys == 1 && key.channels() > 1 {
                // A stereo key for a mono effect: its mid.
                let width = key.channels() as f32;
                for (i, m) in out.iter_mut().enumerate() {
                    *m = (0..key.channels()).map(|c| key.channel(c)[i]).sum::<f32>() / width;
                }
            } else {
                out.copy_from_slice(key.channel(k.min(key.channels().saturating_sub(1))));
            }
            for m in out.iter_mut() {
                *m += KEY_FLOOR;
            }
            self.pointers[self.channels + k] = out.as_mut_ptr();
        }
        self.run(audio, params);
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        if !self.fits(audio) {
            return;
        }
        // The input keys itself, over the floor.
        let frames = audio.frames();
        let stride = self.key_mix.len() / self.keys.max(1);
        for k in 0..self.keys {
            let out = &mut self.key_mix[k * stride..k * stride + frames];
            for (m, x) in out.iter_mut().zip(audio.channel(k.min(audio.channels() - 1))) {
                *m = x + KEY_FLOOR;
            }
            self.pointers[self.channels + k] = out.as_mut_ptr();
        }
        self.run(audio, params);
    }

    fn reset(&mut self) {
        unsafe { signalsmith_reset(self.raw.as_ptr()) };
    }
}

impl Signalsmith {
    /// The library copies each block into buffers `prepare` sized and writes every channel it was prepared for: a
    /// longer block, or fewer channels, would run past them. The mix never sends one; should anything, the block
    /// passes untouched rather than reach the library.
    fn fits(&self, audio: &AudioBlock) -> bool {
        audio.frames() <= self.max_block && audio.channels() >= self.channels
    }

    fn run(&mut self, audio: &mut AudioBlock, params: &Params) {
        for (i, p) in self.info.params.iter().enumerate() {
            if p.meter {
                continue;
            }
            let v = params.get(i);
            if v != self.sent[i] {
                self.sent[i] = v;
                unsafe { signalsmith_set(self.raw.as_ptr(), i as c_int, (v + self.offsets[i]) as f64) };
            }
        }
        if self.fresh {
            // The library fades every change over 20 ms; the values an insert starts with apply at once.
            unsafe { signalsmith_reset(self.raw.as_ptr()) };
            self.fresh = false;
        }
        let frames = audio.frames();
        let channels = audio.channels().min(self.pointers.len());
        let power = |audio: &AudioBlock| -> f32 { (0..channels).map(|c| audio.channel(c).iter().map(|x| x * x).sum::<f32>()).sum::<f32>() };
        let before = if self.reduction.is_some() { power(audio) } else { 0.0 };
        for c in 0..channels {
            self.pointers[c] = audio.channel_mut(c).as_mut_ptr();
        }
        let p = self.pointers.as_mut_ptr();
        unsafe { signalsmith_process(self.raw.as_ptr(), p, p, frames as c_int) };
        // (With a key, `p` holds the main channels then the key: the library writes only the main ones.)
        if let Some(meter) = self.reduction {
            let after = power(audio);
            // Within the meter's range: a gate closing on near-silence would read hundreds of dB.
            let db = if before > 1e-12 { (10.0 * (before / after.max(1e-30)).log10()).clamp(0.0, 40.0) } else { 0.0 };
            params.report(meter, db);
        }
    }

}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::plugin::AudioBlock;

    fn run(effect: &mut Signalsmith, params: &Params, signal: impl Fn(usize) -> f32, blocks: usize) -> Vec<f32> {
        let mut out = Vec::new();
        for b in 0..blocks {
            let mut data: Vec<f32> = (0..480).map(|i| signal(b * 480 + i)).collect();
            data.extend(data.clone());
            effect.process(&mut AudioBlock::new(&mut data, 480, 480, 2), params);
            out.extend_from_slice(&data[..480]);
        }
        out
    }

    #[test]
    fn every_effect_describes_its_parameters_in_real_units() {
        for id in IDS {
            let e = create(id).unwrap();
            let info = e.info();
            assert!(!info.params.is_empty(), "{id}");
            for p in info.params {
                assert!(p.min <= p.default && p.default <= p.max, "{id} {}: {} ≤ {} ≤ {}", p.id, p.min, p.default, p.max);
            }
            for preset in info.presets {
                for (pid, v) in preset.values {
                    let p = info.params.iter().find(|p| p.id == *pid).unwrap_or_else(|| panic!("{id} preset {}: no {pid}", preset.name));
                    assert!(*v >= p.min && *v <= p.max, "{id} preset {} {pid} = {v} outside {}..{}", preset.name, p.min, p.max);
                }
            }
        }
        let limiter = describe(2);
        let limit = limiter.params.iter().find(|p| p.id == "outputLimit").unwrap();
        assert_eq!(limit.unit, "dB", "a gain is shown in dB");
        assert!((limit.default + 3.0).abs() < 0.01, "the library's −3 dB default: {}", limit.default);
    }

    #[test]
    fn the_gate_at_its_lowest_never_cuts_a_quiet_passage() {
        // Room tone at −85 dB, under the library's −80 dB gate: before the floor it was cut to silence and back.
        let mut dynamics = Signalsmith::new(1);
        let params = Params::new(dynamics.info().params);
        params.set(params.index_of("expander.ratio").unwrap(), 1.0);
        dynamics.prepare(48_000.0, 480, 2);
        let level = 10f32.powf(-85.0 / 20.0);
        let out = run(&mut dynamics, &params, |i| (2.0 * std::f32::consts::PI * 300.0 * i as f32 / 48_000.0).sin() * level, 100);
        let peak = out[out.len() - 4800..].iter().fold(0.0f32, |m, x| m.max(x.abs()));
        let db = 20.0 * (peak / level).log10();
        assert!(db.abs() < 0.5, "passed untouched: {db} dB");
    }

    #[test]
    fn the_eq_cuts_and_boosts_where_it_is_told() {
        let mut eq = Signalsmith::new(0);
        let params = Params::new(eq.info().params);
        let set = |id: &str, v: f32| params.set(params.index_of(id).unwrap(), v);
        set("peak2.hz", 1000.0);
        set("peak2.db", -6.0);
        set("peak2.q", 1.0);
        eq.prepare(48_000.0, 480, 2);
        let out = run(&mut eq, &params, |i| (2.0 * std::f32::consts::PI * 1000.0 * i as f32 / 48_000.0).sin() * 0.5, 50);
        let peak = out[out.len() - 480..].iter().fold(0.0f32, |m, x| m.max(x.abs()));
        let db = 20.0 * (peak / 0.5).log10();
        assert!((db + 6.0).abs() < 0.2, "−6 dB at the centre: {db}");
    }

    #[test]
    fn the_true_peak_limiter_keeps_inter_sample_peaks_under_its_limit() {
        let mut limiter = Signalsmith::new(2);
        let params = Params::new(limiter.info().params);
        for (id, v) in SPECS[2].presets[0].values {
            params.set(params.index_of(id).unwrap(), *v);
        }
        limiter.prepare(48_000.0, 480, 2);
        assert!(limiter.latency() > 0);
        // A quarter-rate sine at a phase that puts its true peak between samples, 12 dB too hot.
        let out = run(&mut limiter, &params, |i| 4.0 * (std::f32::consts::FRAC_PI_2 * i as f32 + std::f32::consts::FRAC_PI_4).sin(), 100);
        let mut meter = ebur128::EbuR128::new(1, 48_000, ebur128::Mode::TRUE_PEAK).unwrap();
        meter.add_frames_f32(&out[out.len() / 2..]).unwrap();
        let tp = 20.0 * meter.true_peak(0).unwrap().log10();
        assert!(tp <= -0.9, "true peak {tp} dBTP");
        let reduction = params.get(params.index_of("reduction").unwrap());
        assert!(reduction > 10.0, "it reports what it took off: {reduction}");
    }
}


