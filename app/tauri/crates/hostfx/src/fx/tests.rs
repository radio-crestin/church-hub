//! Tests every host effect must pass (finite, no denormals, no allocation on the audio thread, a
//! CPU budget, nulls, latency, presets, smooth parameters), then each effect's own behaviour.
//! Numbers for docs/host-fx.md: `cargo test -p audio-engine --lib fx::tests -- --nocapture`.

use super::{create, IDS};
use crate::dsp::{db, to_db};
use crate::plugin::{AudioBlock, Params, Plugin};
use std::f32::consts::PI;
use std::time::Instant;

const SR: f32 = 48_000.0;
const BLOCK: usize = 64;

struct Rig {
    plugin: Box<dyn Plugin>,
    params: Params,
    channels: usize,
    buffer: Vec<f32>,
}

impl Rig {
    fn new(id: &str, channels: usize, settings: &[(&str, f32)]) -> Self {
        let mut plugin = create(id).unwrap_or_else(|| panic!("no effect {id}"));
        plugin.prepare(SR, BLOCK, channels);
        let params = Params::new(plugin.info().params);
        let mut rig = Self { plugin, params, channels, buffer: vec![0.0; BLOCK * channels] };
        rig.set(settings);
        rig
    }

    fn set(&mut self, settings: &[(&str, f32)]) {
        for &(id, value) in settings {
            let index = self.params.index_of(id).unwrap_or_else(|| panic!("{} has no {id}", self.plugin.info().id));
            self.params.set(index, value);
        }
    }

    /// One block of planar input (`channels` × `BLOCK`) through the effect.
    fn block(&mut self, input: &[f32]) -> &[f32] {
        self.buffer.copy_from_slice(input);
        self.plugin.process(&mut AudioBlock::new(&mut self.buffer, BLOCK, BLOCK, self.channels), &self.params);
        &self.buffer
    }

    /// Whole signals (one per channel, a multiple of BLOCK long) through the effect.
    fn run(&mut self, input: &[Vec<f32>]) -> Vec<Vec<f32>> {
        let len = input[0].len();
        let mut out = vec![Vec::with_capacity(len); self.channels];
        let mut block = vec![0.0; BLOCK * self.channels];
        for start in (0..len).step_by(BLOCK) {
            for c in 0..self.channels {
                block[c * BLOCK..(c + 1) * BLOCK].copy_from_slice(&input[c][start..start + BLOCK]);
            }
            let processed = self.block(&block).to_vec();
            for c in 0..self.channels {
                out[c].extend_from_slice(&processed[c * BLOCK..(c + 1) * BLOCK]);
            }
        }
        out
    }

    fn meter(&self, id: &str) -> f32 {
        self.params.get(self.params.index_of(id).unwrap())
    }
}

fn blocks(seconds: f32) -> usize {
    ((seconds * SR) as usize).div_ceil(BLOCK) * BLOCK
}

fn sine(frequency: f32, amplitude: f32, seconds: f32) -> Vec<f32> {
    (0..blocks(seconds)).map(|i| amplitude * (2.0 * PI * frequency * i as f32 / SR).sin()).collect()
}

fn impulse(seconds: f32) -> Vec<f32> {
    let mut x = vec![0.0; blocks(seconds)];
    x[0] = 1.0;
    x
}

fn noise(amplitude: f32, seconds: f32, seed: u32) -> Vec<f32> {
    let mut rng = crate::dsp::random::Rng::new(seed);
    (0..blocks(seconds)).map(|_| amplitude * rng.next_bipolar()).collect()
}

fn stereo(x: Vec<f32>) -> Vec<Vec<f32>> {
    vec![x.clone(), x]
}

fn peak(x: &[f32]) -> f32 {
    x.iter().fold(0.0f32, |m, v| m.max(v.abs()))
}

/// Settings under which each effect must pass its input through unchanged (but for its latency).
fn neutral(id: &str) -> &'static [(&'static str, f32)] {
    match id {
        "plate" | "hall" | "room" | "tempo-delay" | "slapback" | "chorus" | "saturator" => &[("mix", 0.0)],
        "bus-comp" => &[("ratio", 1.0), ("makeup", 0.0)],
        "vocal-opto" => &[("peakReduction", 0.0), ("gain", 0.0)],
        "de-esser" => &[("range", 0.0)],
        "limiter" => &[("ceiling", 0.0), ("drive", 0.0)],
        id if id.starts_with("aw-") => &[("mix", 0.0)],
        "ss-eq" => &[("hpfHz", 0.0)],
        "ss-dynamics" => &[("mix", 0.0)],
        "ss-limiter" => &[("outputLimit", 0.0), ("inputGain", 0.0)],
        "ss-reverb" => &[("dry", 0.0), ("wet", -200.0)],
        "speech-agc" => &[("maxGain", 0.0)],
        "speech-denoise" => &[("reduction", 6.0)],
        "voice-isolator" => &[("isolation", 0.0)],
        "loudness-leveler" => &[("maxBoost", 0.0), ("maxCut", 0.0)],
        "ai-analyzer" => &[],
        _ => unreachable!("add {id} to neutral()"),
    }
}

/// Every way to set an effect the tests try: defaults, each preset, all at minimum, all at maximum.
fn settings_of(id: &str) -> Vec<Vec<(&'static str, f32)>> {
    let info = create(id).unwrap().info();
    let controls = info.params.iter().filter(|p| !p.meter);
    let mut all = vec![vec![]];
    all.extend(info.presets.iter().map(|p| p.values.to_vec()));
    all.push(controls.clone().map(|p| (p.id, p.min)).collect());
    all.push(controls.map(|p| (p.id, p.max)).collect());
    all
}

#[test]
fn every_effect_is_in_the_catalog_with_presets_in_range() {
    let catalog = crate::plugin::catalog();
    for id in IDS {
        let info = catalog.iter().find(|i| i.id == id).unwrap_or_else(|| panic!("{id} missing from the catalog"));
        assert!(!info.description.is_empty() && !info.category.is_empty());
        assert!(info.tags.len() >= 4 && info.notes.len() > 200, "{id} needs scenarios and notes an agent can search");
        assert!(!info.source.is_empty(), "{id} needs its source and license");
        for p in info.params {
            assert!(!p.help.is_empty(), "{id}.{} needs help", p.id);
        }
        assert!(info.presets.len() >= 3, "{id} needs presets for live use");
        for preset in info.presets {
            for &(param, value) in preset.values {
                let p = info.params.iter().find(|p| p.id == param).unwrap_or_else(|| panic!("{id} preset {} sets unknown {param}", preset.name));
                assert!(!p.meter && value >= p.min && value <= p.max, "{id} preset {}: {param} = {value} out of range", preset.name);
            }
        }
        for p in info.params {
            assert!(p.min < p.max && p.default >= p.min && p.default <= p.max, "{id}.{}", p.id);
        }
    }
}

#[test]
fn every_effect_stays_finite_and_never_produces_denormals() {
    crate::denormals::flush_to_zero();
    for id in IDS {
        for settings in settings_of(id) {
            for channels in [1, 2] {
                let mut rig = Rig::new(id, channels, &settings);
                let mut input = impulse(0.25);
                input.extend(noise(4.0, 0.5, 7));
                input.extend(sine(7000.0, 2.0, 0.25));
                input.extend(vec![1e-30; blocks(0.1)]);
                input.extend(vec![0.0; blocks(4.0)]);
                let out = rig.run(&vec![input; channels]);
                for (c, channel) in out.iter().enumerate() {
                    for (i, &y) in channel.iter().enumerate() {
                        assert!(y.is_finite(), "{id} {settings:?}: {y} at {i} on channel {c}");
                        assert!(y == 0.0 || y.abs() >= f32::MIN_POSITIVE, "{id}: denormal {y} at {i}");
                        assert!(y.abs() < 1000.0, "{id} {settings:?}: runaway {y} at {i}");
                    }
                }
            }
        }
    }
}

#[test]
fn no_effect_allocates_or_frees_on_the_audio_thread() {
    for id in IDS {
        let mut rig = Rig::new(id, 2, &[]);
        let loud = noise(1.0, 0.1, 3);
        let mut input = vec![0.0; BLOCK * 2];
        input[..BLOCK].copy_from_slice(&loud[..BLOCK]);
        input[BLOCK..].copy_from_slice(&loud[BLOCK..2 * BLOCK]);
        let maxima: Vec<(&str, f32)> = rig.plugin.info().params.iter().filter(|p| !p.meter).map(|p| (p.id, p.max)).collect();
        assert_no_alloc::assert_no_alloc(|| {
            for round in 0..200 {
                if round == 50 {
                    rig.set(&maxima);
                }
                rig.block(&input);
            }
            rig.plugin.reset();
            rig.block(&input);
        });
    }
}

#[test]
fn every_effect_passes_its_input_through_when_set_neutral() {
    // The true-peak limiter runs between oversampling filters, which are flat but not bit-exact:
    // `the_true_peak_limiter_is_flat_below_its_limit` holds it to that instead. The speech denoise is
    // a neural filter with no neutral setting: its own tests check what it does to speech and its delay.
    // Offloaded effects wait for their worker, as in a render: in a busy test run a late worker would hand back
    // the dry signal (right live, but not what this checks).
    crate::fx::offload::set_blocking(true);
    for id in IDS.iter().filter(|id| !["ss-limiter", "speech-denoise"].contains(id)) {
        let mut rig = Rig::new(id, 2, neutral(id));
        let latency = rig.plugin.latency() as usize;
        let input = [sine(220.0, 0.03, 0.5), sine(1330.0, 0.03, 0.5)];
        let out = rig.run(&input);
        for c in 0..2 {
            let worst = (latency..out[c].len()).map(|i| (out[c][i] - input[c][i - latency]).abs()).fold(0.0, f32::max);
            assert!(worst < 2e-5 * 0.03, "{id}: off by {worst} on channel {c} (latency {latency})");
        }
    }
}

#[test]
fn effects_that_add_latency_report_it_exactly() {
    for (id, extra) in [("saturator", &[("mix", 0.0)][..]), ("limiter", &[][..]), ("speech-agc", &[("maxGain", 0.0)][..]), ("voice-isolator", &[("isolation", 0.0)][..])] {
        let mut rig = Rig::new(id, 1, extra);
        let latency = rig.plugin.latency() as usize;
        assert!(latency > 0);
        let mut x = impulse(0.1);
        x[0] = 0.25;
        let out = rig.run(&[x]);
        let at = out[0].iter().position(|v| v.abs() > 0.1).unwrap();
        assert_eq!(at, latency, "{id}");
    }
    // The true-peak limiter's oversampling filters spread an impulse a little: its peak lands on the latency.
    let mut rig = Rig::new("ss-limiter", 1, neutral("ss-limiter"));
    let latency = rig.plugin.latency() as usize;
    let mut x = impulse(0.1);
    x[0] = 0.25;
    let out = rig.run(&[x]);
    let at = (0..out[0].len()).max_by(|&a, &b| out[0][a].abs().total_cmp(&out[0][b].abs())).unwrap();
    assert_eq!(at, latency, "ss-limiter");
    for id in IDS.iter().filter(|id| !["saturator", "limiter", "ss-limiter", "speech-agc", "speech-denoise", "voice-isolator"].contains(id)) {
        assert_eq!(Rig::new(id, 2, &[]).plugin.latency(), 0, "{id} adds no latency");
    }
}

#[test]
fn the_true_peak_limiter_is_flat_below_its_limit() {
    let mut rig = Rig::new("ss-limiter", 1, neutral("ss-limiter"));
    let latency = rig.plugin.latency() as usize;
    for frequency in [100.0, 1000.0, 8000.0, 16000.0] {
        let input = sine(frequency, 0.25, 0.5);
        let out = rig.run(&[input.clone()]);
        let tail = out[0].len() / 2;
        let peak_out = out[0][tail..].iter().fold(0.0f32, |m, x| m.max(x.abs()));
        let peak_in = input[tail - latency..].iter().fold(0.0f32, |m, x| m.max(x.abs()));
        let db = 20.0 * (peak_out / peak_in).log10();
        assert!(db.abs() < 0.1, "{frequency} Hz: {db:+.3} dB");
    }
}

/// The largest second difference: what a click or zipper adds to a smooth signal.
fn roughness(x: &[f32]) -> f32 {
    x.windows(3).map(|w| (w[0] - 2.0 * w[1] + w[2]).abs()).fold(0.0, f32::max)
}

/// An effect, its other settings, and a control moved from one value to another.
type Jump = (&'static str, &'static [(&'static str, f32)], (&'static str, f32, f32));

#[test]
fn moving_a_control_does_not_click() {
    let jumps: [Jump; 13] = [
        ("plate", &[], ("mix", 0.0, 100.0)),
        ("hall", &[], ("mix", 0.0, 100.0)),
        ("tempo-delay", &[("bpm", 120.0)], ("mix", 0.0, 100.0)),
        ("bus-comp", &[("ratio", 1.0)], ("makeup", 0.0, 24.0)),
        ("vocal-opto", &[("peakReduction", 0.0)], ("gain", 0.0, 30.0)),
        ("saturator", &[], ("output", -12.0, 12.0)),
        ("saturator", &[("mode", 1.0)], ("drive", 0.0, 24.0)),
        ("chorus", &[], ("mix", 0.0, 100.0)),
        ("limiter", &[("ceiling", 0.0)], ("drive", 0.0, 18.0)),
        ("aw-totape8", &[], ("mix", 0.0, 100.0)),
        ("aw-kplated", &[], ("mix", 0.0, 100.0)),
        ("aw-baxandall2", &[], ("treble", 0.0, 12.0)),
        ("aw-channel9", &[], ("drive", 0.0, 150.0)),
    ];
    for (id, base, (param, from, to)) in jumps {
        let mut rig = Rig::new(id, 1, base);
        rig.set(&[(param, from)]);
        let x = sine(1000.0, 0.05, 1.0);
        let half = x.len() / 2;
        let before = rig.run(&[x[..half].to_vec()]);
        rig.set(&[(param, to)]);
        let after = rig.run(&[x[half..].to_vec()]);
        let steady = roughness(&before[0][half / 2..]).max(1e-6);
        let jump = roughness(&after[0][..2400]);
        // A sine's second difference scales with its level; allow for the louder setting.
        let allowed = steady * if ["makeup", "gain", "output", "drive"].contains(&param) { db(to - from) * 1.2 } else { 30.0 };
        assert!(jump <= allowed, "{id}.{param} {from}→{to}: roughness {jump} vs {steady} steady");
    }
}

/// Budgets per instance, stereo, 64 samples at 48 kHz, in percent of the 1.33 ms period. They
/// leave room for a slower machine than the development one; the measured numbers are printed.
fn budget(id: &str) -> f64 {
    match id {
        "hall" | "room" | "ss-reverb" => 12.0,
        "plate" | "saturator" | "speech-agc" => 8.0,
        _ => 4.0,
    }
}

#[test]
fn every_effect_fits_its_cpu_budget() {
    let period = BLOCK as f64 / SR as f64;
    let input = {
        let x = noise(0.3, 0.01, 11);
        let mut planar = x[..BLOCK].to_vec();
        planar.extend_from_slice(&x[BLOCK..2 * BLOCK]);
        planar
    };
    for id in IDS {
        let mut rig = Rig::new(id, 2, &[]);
        let mut best = f64::MAX;
        for _ in 0..5 {
            let started = Instant::now();
            for _ in 0..400 {
                std::hint::black_box(rig.block(&input));
            }
            best = best.min(started.elapsed().as_secs_f64() / 400.0);
        }
        let percent = best / period * 100.0;
        println!("cpu {id:<12} {:>6.2} µs per 64-sample stereo block = {percent:.2}% of the period", best * 1e6);
        assert!(percent < budget(id), "{id}: {percent:.2}% over its {}% budget", budget(id));
    }
}

// ---------- reverbs ----------

/// The time to fall 60 dB, from the Schroeder backward integral's -5 to -35 dB (T30).
fn rt60(left: &[f32], right: &[f32]) -> f32 {
    let energy: Vec<f64> = left.iter().zip(right).map(|(l, r)| (l * l + r * r) as f64).collect();
    let mut tail = vec![0.0f64; energy.len() + 1];
    for i in (0..energy.len()).rev() {
        tail[i] = tail[i + 1] + energy[i];
    }
    let level = |i: usize| 10.0 * (tail[i] / tail[0]).log10();
    let t5 = (0..energy.len()).find(|&i| level(i) <= -5.0).unwrap();
    let t35 = (0..energy.len()).find(|&i| level(i) <= -35.0).unwrap();
    2.0 * (t35 - t5) as f32 / SR
}

fn correlation(a: &[f32], b: &[f32]) -> f32 {
    let (ab, aa, bb) = a.iter().zip(b).fold((0.0f64, 0.0f64, 0.0f64), |(ab, aa, bb), (&x, &y)| (ab + (x * y) as f64, aa + (x * x) as f64, bb + (y * y) as f64));
    (ab / (aa * bb).sqrt()) as f32
}

#[test]
fn reverbs_decay_in_the_time_they_are_set_to_and_are_wide() {
    for (id, decays) in [("plate", [1.0, 2.5]), ("hall", [1.5, 3.5]), ("room", [0.5, 1.2])] {
        for decay in decays {
            let mut rig = Rig::new(id, 2, &[("decay", decay), ("predelay", 0.0), ("lowCut", 20.0), ("damping", 16000.0), ("highCut", 20000.0)]);
            let out = rig.run(&stereo(impulse(decay * 2.0 + 0.5)));
            let measured = rt60(&out[0], &out[1]);
            println!("rt60 {id:<6} set {decay:.1} s measured {measured:.2} s");
            assert!((measured / decay - 1.0).abs() < 0.35, "{id}: set {decay} s, decays in {measured:.2} s");
            let start = (0.05 * SR) as usize;
            let c = correlation(&out[0][start..], &out[1][start..]);
            assert!(c.abs() < 0.4, "{id}: left and right too alike ({c:.2})");
        }
    }
}

#[test]
fn reverb_tails_end_in_true_silence() {
    crate::denormals::flush_to_zero();
    for id in ["plate", "hall", "room"] {
        let mut rig = Rig::new(id, 2, &[("decay", 1.0)]);
        let mut x = noise(0.5, 0.2, 5);
        x.extend(vec![0.0; blocks(30.0)]);
        let out = rig.run(&stereo(x));
        let last = &out[0][out[0].len() - BLOCK..];
        assert!(last.iter().all(|&v| v == 0.0), "{id} still rings after 30 s: {:?}", &last[..4]);
    }
}

// ---------- delays ----------

fn onsets(x: &[f32], threshold: f32) -> Vec<(usize, f32)> {
    let mut found = Vec::new();
    let mut i = 0;
    while i < x.len() {
        if x[i].abs() > threshold {
            let end = (i + 200).min(x.len());
            found.push((i, peak(&x[i..end])));
            i = end + 1000;
        } else {
            i += 1;
        }
    }
    found
}

const OPEN: [(&str, f32); 5] = [("lowCut", 20.0), ("highCut", 20000.0), ("wobble", 0.0), ("duck", 0.0), ("mix", 100.0)];

#[test]
fn the_tempo_delay_repeats_on_the_beat_and_fades_by_its_feedback() {
    let mut rig = Rig::new("tempo-delay", 2, &OPEN);
    rig.set(&[("bpm", 120.0), ("division", 2.0), ("feedback", 50.0)]);
    let out = rig.run(&stereo(impulse(1.2)));
    let echoes = onsets(&out[0], 0.05);
    assert_eq!(echoes.iter().map(|e| e.0).take(3).collect::<Vec<_>>(), vec![12_000, 24_000, 36_000], "an eighth at 120 BPM is 250 ms");
    assert!((echoes[1].1 / echoes[0].1 - 0.5).abs() < 0.03, "each repeat at the feedback level: {echoes:?}");

    let mut rig = Rig::new("tempo-delay", 2, &OPEN);
    rig.set(&[("bpm", 100.0), ("division", 1.0), ("feedback", 50.0), ("mode", 1.0)]);
    let out = rig.run(&stereo(impulse(1.5)));
    let (left, right) = (onsets(&out[0], 0.05), onsets(&out[1], 0.05));
    assert_eq!(left[0].0, 21_600, "a dotted eighth at 100 BPM is 450 ms");
    assert_eq!(right[0].0, 43_200, "ping-pong: the second repeat is on the right");
}

#[test]
fn a_new_tempo_crossfades_without_a_click() {
    let mut rig = Rig::new("tempo-delay", 1, &OPEN);
    rig.set(&[("bpm", 120.0), ("feedback", 40.0), ("mix", 100.0)]);
    let x = sine(440.0, 0.2, 2.0);
    let half = x.len() / 2;
    let before = rig.run(&[x[..half].to_vec()]);
    rig.set(&[("bpm", 97.0)]);
    let after = rig.run(&[x[half..].to_vec()]);
    let steady = roughness(&before[0][half / 2..]);
    let change = roughness(&after[0][..4800]);
    assert!(change < steady * 2.0, "tempo change roughness {change} vs {steady}");
}

#[test]
fn the_slapback_answers_once_at_its_time() {
    let mut rig = Rig::new("slapback", 2, &OPEN);
    rig.set(&[("time", 110.0), ("feedback", 0.0), ("spread", 0.0)]);
    let out = rig.run(&stereo(impulse(0.5)));
    let echoes = onsets(&out[0], 0.05);
    assert_eq!(echoes.len(), 1);
    assert_eq!(echoes[0].0, 5280);
}

#[test]
fn ducking_lowers_the_repeats_while_the_input_plays() {
    let level = |duck: f32| {
        let mut rig = Rig::new("tempo-delay", 1, &OPEN);
        rig.set(&[("duck", duck), ("feedback", 0.0), ("mix", 100.0)]);
        let out = rig.run(&[sine(300.0, 0.3, 1.0)]);
        peak(&out[0][out[0].len() / 2..])
    };
    assert!(to_db(level(100.0)) < to_db(level(0.0)) - 20.0);
}

// ---------- dynamics ----------

fn steady_peak_db(id: &str, settings: &[(&str, f32)], frequency: f32, level_db: f32) -> f32 {
    let mut rig = Rig::new(id, 2, settings);
    let out = rig.run(&stereo(sine(frequency, db(level_db), 1.5)));
    to_db(peak(&out[0][out[0].len() - 4800..]))
}

#[test]
fn the_bus_compressor_follows_its_static_curve() {
    let settings = [("threshold", -18.0), ("ratio", 4.0), ("knee", 0.0), ("sidechainHp", 20.0), ("release", 1.0), ("attack", 1.0)];
    let out = steady_peak_db("bus-comp", &settings, 1000.0, -6.0);
    assert!((out - -15.0).abs() < 0.6, "-6 dB in at 4:1 over -18 → -15 dB, got {out:.2}");
    let below = steady_peak_db("bus-comp", &settings, 1000.0, -30.0);
    assert!((below - -30.0).abs() < 0.05);
    let mut rig = Rig::new("bus-comp", 2, &settings);
    rig.run(&stereo(sine(1000.0, db(-6.0), 0.5)));
    assert!((rig.meter("reduction") - 9.0).abs() < 1.0, "reports its gain reduction: {}", rig.meter("reduction"));
}

#[test]
fn the_opto_lets_go_fast_at_first_then_slower_after_long_compression() {
    // Time for the reduction to fall below 1 dB after the signal drops, after a short or long burst.
    let recovery = |seconds: f32| {
        let mut rig = Rig::new("vocal-opto", 1, &[("peakReduction", 70.0), ("emphasis", 0.0), ("gain", 0.0)]);
        let mut x = sine(1000.0, db(-6.0), seconds);
        let loud = x.len();
        x.extend(sine(1000.0, db(-40.0), 8.0));
        let out = rig.run(&[x.clone()]);
        let gain_db = |i: usize| to_db(peak(&out[0][i..i + 480])) - to_db(peak(&x[i..i + 480]));
        let reduced = -gain_db(loud - 480);
        let half = (loud..out[0].len() - 480).step_by(480).find(|&i| -gain_db(i) < reduced * 0.5).unwrap();
        let free = (loud..out[0].len() - 480).step_by(480).find(|&i| -gain_db(i) < 1.0).unwrap();
        (reduced, (half - loud) as f32 / SR, (free - loud) as f32 / SR)
    };
    let (reduced, short_half, short_free) = recovery(0.3);
    let (_, long_half, long_free) = recovery(4.0);
    println!("opto: {reduced:.1} dB; half back in {short_half:.2} s; free in {short_free:.2} s after 0.3 s, {long_free:.2} s after 4 s");
    assert!(reduced > 6.0);
    assert!(short_half < 0.2 && long_half < 0.3, "the first half lets go fast");
    assert!(long_free > short_free * 1.5, "longer compression releases slower");
}

#[test]
fn the_de_esser_cuts_esses_and_leaves_the_voice() {
    let settings = [("frequency", 6000.0), ("threshold", -30.0), ("range", 12.0)];
    let ess = steady_peak_db("de-esser", &settings, 8000.0, -12.0);
    let voice = steady_peak_db("de-esser", &settings, 300.0, -12.0);
    assert!(ess < -18.0, "an 8 kHz ess at -12 dB comes out at {ess:.1} dB");
    assert!((voice - -12.0).abs() < 0.1, "a 300 Hz note is untouched: {voice:.2} dB");
    let loud_bright_note = {
        let mut rig = Rig::new("de-esser", 1, &settings);
        let x: Vec<f32> = sine(400.0, db(-6.0), 1.0).iter().zip(sine(7000.0, db(-26.0), 1.0)).map(|(a, b)| a + b).collect();
        rig.run(&[x]);
        rig.meter("reduction")
    };
    assert!(loud_bright_note < 1.0, "highs well under a loud note aren't esses: {loud_bright_note:.1} dB");
}

/// Peaks between samples, by 4× interpolation of the output.
fn true_peak(x: &[f32]) -> f32 {
    let mut os = crate::dsp::oversample::Oversampler4::new();
    let mut highest = 0.0f32;
    for &v in x {
        os.process(v, |u| {
            highest = highest.max(u.abs());
            u
        });
    }
    highest
}

#[test]
fn the_limiter_never_passes_its_ceiling() {
    for (true_peak_on, allowed_overshoot_db) in [(1.0, 0.3), (0.0, 3.0)] {
        let mut rig = Rig::new("limiter", 2, &[("ceiling", -1.0), ("drive", 12.0), ("truePeak", true_peak_on)]);
        // Noise with music's slope: little above 12 kHz (full-band white noise overshoots ~0.7 dB).
        let mut lp = crate::dsp::Svf::new(crate::dsp::SvfMode::LowPass, 12_000.0, 0.707, 0.0, SR);
        let mut x: Vec<f32> = noise(1.2, 1.0, 21).into_iter().map(|v| lp.process(v)).collect();
        x.extend(sine(11_000.0, 0.9, 0.5));
        let out = rig.run(&[x.clone(), x]);
        let ceiling = db(-1.0);
        assert!(peak(&out[0]) <= ceiling * 1.0001, "sample peak {}", peak(&out[0]));
        let tp = to_db(true_peak(&out[0]));
        println!("limiter true peak {} → {tp:.2} dBTP", if true_peak_on > 0.0 { "on" } else { "off" });
        assert!(tp < -1.0 + allowed_overshoot_db, "true peak {tp:.2} dBTP");
    }
}

// ---------- colour and modulation ----------

/// Goertzel magnitude of `frequency` in `x`, Hann-windowed (relative to a full-scale sine ≈ 1).
fn magnitude(x: &[f32], frequency: f32) -> f32 {
    let n = x.len();
    let w = 2.0 * PI * frequency / SR;
    let (mut s1, mut s2) = (0.0f64, 0.0f64);
    let coeff = 2.0 * (w as f64).cos();
    for (i, &v) in x.iter().enumerate() {
        let window = 0.5 - 0.5 * (2.0 * PI * i as f32 / n as f32).cos();
        let s = (v * window) as f64 + coeff * s1 - s2;
        s2 = s1;
        s1 = s;
    }
    let power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
    (power.sqrt() * 4.0 / n as f64) as f32
}

/// The loudest audible alias (a harmonic folded back below 20 kHz) relative to the fundamental,
/// in dB. (Aliases between 20 and 24 kHz are allowed: the half-band filters' transition band.)
fn worst_alias(x: &[f32], fundamental: f32) -> f32 {
    let base = magnitude(x, fundamental);
    (2..40)
        .map(|k| k as f32 * fundamental)
        .filter(|&f| f > SR / 2.0)
        .map(|f| (f % SR).min(SR - f % SR))
        .filter(|&f| f > 50.0 && f < 20_000.0 && (f / fundamental - (f / fundamental).round()).abs() > 0.02)
        .map(|f| to_db(magnitude(x, f) / base))
        .fold(-200.0, f32::max)
}

#[test]
fn saturation_adds_harmonics_without_audible_aliasing() {
    let fundamental = 4_987.0;
    for (mode, name) in [(0.0, "tape"), (1.0, "console")] {
        let mut rig = Rig::new("saturator", 1, &[("mode", mode), ("drive", 18.0), ("warmth", 0.0)]);
        let out = rig.run(&[sine(fundamental, 0.7, 1.0)]);
        let tail = &out[0][out[0].len() / 2..];
        let third = to_db(magnitude(tail, 3.0 * fundamental) / magnitude(tail, fundamental));
        let alias = worst_alias(tail, fundamental);
        // The same curve without oversampling, for comparison.
        let naive: Vec<f32> = sine(fundamental, 0.7, 1.0)
            .iter()
            .map(|&v| {
                let g = db(18.0);
                if mode == 0.0 {
                    ((v * g + 0.18).tanh() - 0.18f32.tanh()) / g
                } else {
                    let u = (v * g).clamp(-1.5, 1.5);
                    (u - 4.0 / 27.0 * u * u * u) / g
                }
            })
            .collect();
        let naive_alias = worst_alias(&naive[naive.len() / 2..], fundamental);
        println!("saturator {name}: 3rd harmonic {third:.1} dBc; worst alias {alias:.1} dBc (without oversampling {naive_alias:.1} dBc)");
        assert!(third > -40.0, "{name} saturates");
        assert!(alias < -70.0, "{name}: alias at {alias:.1} dBc");
    }
}

#[test]
fn the_doubler_makes_two_different_sides_and_the_chorus_moves() {
    let mut rig = Rig::new("chorus", 2, &[("mode", 1.0), ("mix", 100.0)]);
    let out = rig.run(&stereo(noise(0.3, 1.0, 9)));
    let c = correlation(&out[0][4800..], &out[1][4800..]);
    assert!(c < 0.7, "doubled sides differ: {c:.2}");
    let mut rig = Rig::new("chorus", 1, &[("mode", 0.0), ("mix", 100.0), ("depth", 100.0)]);
    let out = rig.run(&[sine(1000.0, 0.5, 2.0)]);
    let a = peak(&out[0][24_000..24_480]);
    let b = (24_000..90_000).step_by(480).map(|i| peak(&out[0][i..i + 480])).fold(f32::MAX, f32::min);
    assert!(a > 0.0 && b < a * 0.98, "the chorus sweeps: {a} vs {b}");
}

// ---------- Airwindows ----------

#[test]
fn every_airwindows_effect_is_listed_and_runs() {
    for id in super::airwindows::ids() {
        assert!(IDS.contains(&id), "{id} missing from IDS");
        let preset = create(id).unwrap().info().presets[0].values;
        let mut rig = Rig::new(id, 2, preset);
        let input = stereo(noise(0.25, 1.0, 5));
        let out = rig.run(&input);
        let change = out[0].iter().zip(&input[0]).map(|(y, x)| (y - x).abs()).fold(0.0, f32::max);
        assert!(change > 0.01, "{id}'s first preset changes the sound (by {change})");
    }
}

#[test]
fn airwindows_input_above_full_scale_is_clipped_so_nothing_runs_away() {
    for id in super::airwindows::ids() {
        let mut rig = Rig::new(id, 2, &[]);
        let out = rig.run(&stereo(sine(220.0, 4.0, 3.0)));
        assert!(out.iter().flatten().all(|y| y.is_finite() && y.abs() < 50.0), "{id}");
    }
}

/// Our no-allocation test can't see C++ `new`, so this keeps allocation out of the vendored
/// processing code: a new effect that allocates while processing fails here.
#[test]
fn the_vendored_airwindows_processing_code_does_not_allocate() {
    let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("vendor/airwindows/effects");
    for entry in std::fs::read_dir(dir).unwrap() {
        let path = entry.unwrap().path();
        if !path.to_string_lossy().ends_with("Proc.cpp") {
            continue;
        }
        let code = std::fs::read_to_string(&path).unwrap();
        let words: Vec<&str> = code.split(|c: char| !(c.is_alphanumeric() || c == '_')).collect();
        for word in ["new", "malloc", "calloc", "realloc", "vector", "string", "push_back", "insert"] {
            assert!(!words.contains(&word), "{} uses {word:?} while processing", path.display());
        }
    }
}

// ---------- the catalog for agents and docs ----------

/// Rounds the f32 noise out of numbers (0.1 for 0.10000000149011612) and sorts object keys.
fn tidy(value: serde_json::Value) -> serde_json::Value {
    use serde_json::Value;
    match value {
        Value::Number(n) if n.is_f64() => {
            let x = n.as_f64().unwrap();
            let rounded = format!("{:.6}", x).parse::<f64>().unwrap();
            serde_json::json!(if rounded.fract() == 0.0 && rounded.abs() < 1e15 { serde_json::json!(rounded as i64) } else { serde_json::json!(rounded) })
        }
        Value::Array(items) => Value::Array(items.into_iter().map(tidy).collect()),
        // Keys sorted here, not by serde_json: another crate in the workspace turns on its
        // preserve_order, which would otherwise reorder the catalog under `cargo test --workspace`.
        Value::Object(map) => {
            let mut entries: Vec<_> = map.into_iter().map(|(k, v)| (k, tidy(v))).collect();
            entries.sort_by(|a, b| a.0.cmp(&b.0));
            Value::Object(entries.into_iter().collect())
        }
        other => other,
    }
}

fn number(x: f32) -> String {
    let s = format!("{:.3}", x);
    s.trim_end_matches('0').trim_end_matches('.').to_owned()
}

fn catalog_markdown() -> String {
    let mut md = String::from(
        "# Host FX catalog\n\nEvery host effect: what it's for, how to use it live, each parameter and each preset. Generated from the effects' Rust definitions (`desktop/src-tauri/audio-engine/src/fx/`); do not edit.\nOpen it to choose an effect for a situation, or search it: `grep -n -i \"ballad\\|lead vocal\" docs/host-fx.md docs/host-fx-catalog.md`. Why these designs and their measurements: [host-fx.md](host-fx.md).\n\nRegenerate: `UPDATE_CATALOG=1 cargo test -p audio-engine --lib catalog_files` (from `desktop/src-tauri`).\n",
    );
    for info in super::infos() {
        let mut plugin = create(info.id).unwrap();
        plugin.prepare(SR, BLOCK, 2);
        let latency = plugin.latency() as f32 / SR * 1000.0;
        md += &format!("\n## {} (`{}`)\n\n{} — *{}*. Latency at 48 kHz: {}.\n\n", info.name, info.id, info.description, info.category, if latency > 0.0 { format!("{} ms", number(latency)) } else { "none".into() });
        md += &format!("**Use for:** {}.\n\n{}\n\n**Source and license:** {}\n\n", info.tags.join(", "), info.notes, info.source);
        md += "| Parameter | Range | Default | What it does |\n|---|---|---|---|\n";
        for p in info.params {
            let range = if !p.choices.is_empty() {
                p.choices.join(" / ")
            } else if p.meter {
                format!("reads {}–{} {}", number(p.min), number(p.max), p.unit)
            } else {
                format!("{}–{} {}", number(p.min), number(p.max), p.unit)
            };
            let default = if p.meter { "—".to_owned() } else if !p.choices.is_empty() { p.choices[p.default as usize].to_owned() } else { format!("{} {}", number(p.default), p.unit) };
            md += &format!("| {} (`{}`) | {} | {} | {} |\n", p.name, p.id, range.trim(), default.trim(), p.help);
        }
        md += "\n| Preset | For | Sets |\n|---|---|---|\n";
        for preset in info.presets {
            let sets: Vec<String> = preset
                .values
                .iter()
                .map(|&(id, v)| {
                    let p = info.params.iter().find(|p| p.id == id).unwrap();
                    if p.choices.is_empty() { format!("{id} {}", number(v)) } else { format!("{id} {}", p.choices[v as usize]) }
                })
                .collect();
            md += &format!("| {} | {} | {} |\n", preset.name, preset.description, sets.join(", "));
        }
    }
    md
}

/// The catalog as the MCP server ships it (offline search) and as docs. A test, so a changed
/// effect can't leave them stale: UPDATE_CATALOG=1 writes them.
#[test]
fn catalog_files_are_current() {
    let effects: Vec<_> = super::infos().collect();
    let json = serde_json::to_string_pretty(&tidy(serde_json::to_value(&effects).unwrap())).unwrap();
    let ts = format!(
        "// The host effects' catalog, for searching and docs when the desktop app isn't running. Generated from the\n// effects' Rust definitions by audio-engine's fx tests; do not edit. Regenerate (from desktop/src-tauri):\n//   UPDATE_CATALOG=1 cargo test -p audio-engine --lib catalog_files\n\nimport type {{ EngineEffect }} from './engine-client.js';\n\nexport const EFFECTS_CATALOG: EngineEffect[] = {json};\n"
    );
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../..");
    for (path, text) in [("src/hostfx/effects-catalog.ts", ts), ("docs/host-fx-catalog.md", catalog_markdown())] {
        let file = root.join(path);
        if std::env::var("UPDATE_CATALOG").is_ok() {
            std::fs::write(&file, &text).unwrap();
        } else {
            let current = std::fs::read_to_string(&file).unwrap_or_default();
            assert!(current == text, "{path} is out of date: UPDATE_CATALOG=1 cargo test -p audio-engine --lib catalog_files");
        }
    }
}

// ---- The voice isolator with its model ----
//
// These need Inworld's weights and ONNX Runtime (neither is in the repository): `bun run fetch:onnxruntime`, then
// `AI_MIXING_MODELS_DOWNLOAD=1 cargo test -p audio-engine --lib voice_isolator -- --ignored --nocapture`
// (the first run downloads the weights into the data dir's models/voice-isolator, or AI_MIXING_MODELS).

mod voice_isolator {
    use crate::fx::offload::Effect;
    use crate::fx::voice_isolator::{model, model::Device, VoiceIsolator, CPU, DOWNLOADING, STARTING, TOO_SLOW, UNAVAILABLE};
    use crate::plugin::{AudioBlock, Params};
    use std::time::{Duration, Instant};

    const NEEDS: &str = "needs the voice isolator's model and ONNX Runtime";

    fn speech() -> Vec<f32> {
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/speech-librispeech-2277.wav");
        let mut reader = hound::WavReader::open(path).unwrap();
        assert_eq!(reader.spec().sample_rate, 48_000);
        reader.samples::<i16>().map(|s| s.unwrap() as f32 / 32768.0).collect()
    }

    /// Broadband rumble-and-hiss plus a 100 Hz hum, scaled to `snr_db` under the speech.
    fn noise_for(clean: &[f32], snr_db: f32) -> Vec<f32> {
        let mut rng = crate::dsp::random::Rng::new(5);
        let mut low = 0.0f32;
        let raw: Vec<f32> = (0..clean.len())
            .map(|i| {
                let white = rng.next_bipolar();
                low += 0.05 * (white - low);
                let hum = (2.0 * std::f32::consts::PI * 100.0 * i as f32 / 48_000.0).sin();
                0.5 * white + 3.0 * low + 0.3 * hum
            })
            .collect();
        let power = |x: &[f32]| x.iter().map(|v| (*v as f64).powi(2)).sum::<f64>();
        let gain = ((power(clean) / power(&raw)) / 10f64.powf(snr_db as f64 / 10.0)).sqrt() as f32;
        raw.iter().map(|v| v * gain).collect()
    }

    fn snr_db(clean: &[f32], estimate: &[f32]) -> f64 {
        let signal: f64 = clean.iter().map(|v| (*v as f64).powi(2)).sum();
        let error: f64 = clean.iter().zip(estimate).map(|(c, e)| (*c as f64 - *e as f64).powi(2)).sum();
        10.0 * (signal / error).log10()
    }

    /// An isolator on `device` (0 the GPU if any, 1 the CPU), its model loaded; `offline` as in a render.
    fn ready(device: f32, offline: bool) -> (VoiceIsolator, Params) {
        let params = Params::new(crate::fx::voice_isolator::INFO.params);
        params.set(1, device);
        let mut isolator = VoiceIsolator::default();
        isolator.set_offline(offline);
        isolator.prepare(48_000.0, 480, 1);
        let started = Instant::now();
        let mut silence = vec![0.0f32; 480];
        loop {
            isolator.process(&mut AudioBlock::new(&mut silence, 480, 480, 1), &params);
            let status = params.get(2);
            if ![STARTING, DOWNLOADING].contains(&status) {
                assert_ne!(status, UNAVAILABLE, "{NEEDS}: see the test's output");
                break;
            }
            assert!(started.elapsed() < Duration::from_secs(900), "the model didn't load");
            std::thread::sleep(Duration::from_millis(20));
        }
        isolator.reset();
        (isolator, params)
    }

    /// `input` through the isolator in 480-sample blocks, aligned back by its latency.
    fn run(isolator: &mut VoiceIsolator, params: &Params, input: &[f32]) -> Vec<f32> {
        let latency = VoiceIsolator::LATENCY;
        let padded: Vec<f32> = input.iter().copied().chain(std::iter::repeat_n(0.0, latency + 480)).collect();
        let mut out = Vec::with_capacity(padded.len());
        for block in padded.chunks(480) {
            let mut data = block.to_vec();
            let n = data.len();
            isolator.process(&mut AudioBlock::new(&mut data, n, n, 1), params);
            out.extend(data);
        }
        out[latency..latency + input.len()].to_vec()
    }

    #[test]
    #[ignore = "needs the voice isolator's model and ONNX Runtime"]
    fn voice_isolator_improves_the_snr_of_noisy_speech() {
        let clean = speech();
        let noise = noise_for(&clean, 5.0);
        let noisy: Vec<f32> = clean.iter().zip(&noise).map(|(c, n)| c + n).collect();
        let (mut isolator, params) = ready(1.0, true);
        let out = run(&mut isolator, &params, &noisy);
        // Past the first half second, while the stream starts.
        let from = 24_000;
        let before = snr_db(&clean[from..], &noisy[from..]);
        let after = snr_db(&clean[from..], &out[from..]);
        println!("voice-isolator: SNR {before:.1} dB noisy, {after:.1} dB isolated (+{:.1} dB)", after - before);
        assert!(after - before > 6.0, "SNR {before:.1} → {after:.1} dB");
        // At 0 % the voice comes back untouched.
        params.set(0, 0.0);
        isolator.reset();
        let dry = run(&mut isolator, &params, &noisy);
        let worst = dry.iter().zip(&noisy).map(|(a, b)| (a - b).abs()).fold(0.0, f32::max);
        assert!(worst < 1e-6, "isolation 0 % changed the voice by {worst}");
    }

    #[test]
    #[ignore = "needs the voice isolator's model and ONNX Runtime"]
    fn voice_isolator_output_lines_up_at_its_reported_latency() {
        let clean = speech();
        let noise = noise_for(&clean, 10.0);
        let noisy: Vec<f32> = clean.iter().zip(&noise).map(|(c, n)| c + n).collect();
        let (mut isolator, params) = ready(1.0, true);
        let latency = VoiceIsolator::LATENCY;
        assert_eq!(Effect::latency(&isolator) as usize, latency);
        assert_eq!(latency, model::N_FFT + model::LOOKAHEAD * model::HOP);
        // Not aligned here, with room for a search either side.
        let padded: Vec<f32> = noisy.iter().copied().chain(std::iter::repeat_n(0.0, 2 * latency)).collect();
        let mut out = Vec::new();
        for block in padded.chunks(480) {
            let mut data = block.to_vec();
            let n = data.len();
            isolator.process(&mut AudioBlock::new(&mut data, n, n, 1), &params);
            out.extend(data);
        }
        let correlation = |lag: usize| -> f64 { (0..clean.len()).map(|i| out[i + lag] as f64 * clean[i] as f64).sum() };
        let best = (latency - 960..latency + 960).max_by(|&a, &b| correlation(a).total_cmp(&correlation(b))).unwrap();
        assert!((best as i64 - latency as i64).abs() <= 2, "lines up at {best}, reports {latency}");
    }

    #[test]
    #[ignore = "needs the voice isolator's model and ONNX Runtime"]
    fn voice_isolator_falls_back_to_the_cpu() {
        // A GPU this platform's runtime doesn't have (CoreML on Windows and Linux, DirectML on a Mac) fails to
        // load, and the CPU takes over.
        let missing = if cfg!(target_os = "macos") { Device::DirectMl } else { Device::CoreMl };
        let mut fallback = model::load_on(&[missing, Device::Cpu]).expect(NEEDS);
        assert_eq!(fallback.device, Device::Cpu);
        let hop = model::time_hop(&mut fallback, 5).unwrap();
        // And what "GPU if available" picks here: the GPU where there is one, else the CPU.
        let auto = model::load(true).expect(NEEDS);
        println!("voice-isolator: GPU if available → {:?}; a CPU hop takes {:.1} ms", auto.device, hop.as_secs_f64() * 1000.0);
        if model::gpu_kind().is_none() {
            assert_eq!(auto.device, Device::Cpu);
        }
    }

    #[test]
    #[ignore = "needs the voice isolator's model and ONNX Runtime"]
    fn voice_isolator_on_a_cpu_too_slow_for_live_passes_the_voice_through() {
        let (mut isolator, params) = ready(1.0, false);
        let clean = speech();
        let out = run(&mut isolator, &params, &clean);
        let status = params.get(2);
        println!("voice-isolator: live on the CPU: {}", crate::fx::voice_isolator::INFO.params[2].choices[status as usize]);
        if status == TOO_SLOW {
            let worst = out.iter().zip(&clean).map(|(a, b)| (a - b).abs()).fold(0.0, f32::max);
            assert!(worst < 1e-6, "bypassed, but the voice changed by {worst}");
        } else {
            assert_eq!(status, CPU, "a CPU fast enough runs live");
        }
    }
}

// ---------- AI analyzer ----------

#[test]
fn the_analyzer_adds_no_latency_and_leaves_the_audio_bit_for_bit() {
    let mut rig = Rig::new("ai-analyzer", 2, &[]);
    assert_eq!(rig.plugin.latency(), 0);
    let input = [noise(0.5, 2.0, 3), sine(440.0, 0.25, 2.0)];
    let input = [input[0][..blocks(2.0)].to_vec(), input[1][..blocks(2.0)].to_vec()];
    let out = rig.run(&input);
    assert_eq!(out[0], input[0]);
    assert_eq!(out[1], input[1]);
}

/// The analyzer's meters after `x` (mono) went through it.
fn analysed(x: &[f32]) -> Rig {
    let mut rig = Rig::new("ai-analyzer", 1, &[]);
    let len = x.len() / BLOCK * BLOCK;
    rig.run(&[x[..len].to_vec()]);
    rig
}

#[test]
fn the_analyzer_hears_pitch_tone_and_noise() {
    // A sung-like tone: 220 Hz with harmonics.
    let tone: Vec<f32> = (0..blocks(3.0)).map(|i| {
        let t = i as f32 / SR;
        0.2 * (2.0 * PI * 220.0 * t).sin() + 0.1 * (2.0 * PI * 440.0 * t).sin() + 0.05 * (2.0 * PI * 660.0 * t).sin()
    }).collect();
    let rig = analysed(&tone);
    assert!((rig.meter("pitch") - 220.0).abs() < 2.0, "pitch {}", rig.meter("pitch"));
    assert!(rig.meter("voiced") > 80.0, "voiced {}", rig.meter("voiced"));
    assert!(rig.meter("flatness") < 0.05, "flatness {}", rig.meter("flatness"));
    assert!((rig.meter("centroid") - 300.0).abs() < 60.0, "centroid {}", rig.meter("centroid"));
    let level = rig.meter("level");
    assert!((level - 10.0 * (0.2f32 * 0.2 / 2.0 + 0.1 * 0.1 / 2.0 + 0.05 * 0.05 / 2.0).log10()).abs() < 0.5, "level {level}");

    let rig = analysed(&noise(0.3, 3.0, 9));
    assert!(rig.meter("flatness") > 0.3, "white noise flatness {}", rig.meter("flatness"));
    assert!(rig.meter("voiced") < 20.0, "white noise voiced {}", rig.meter("voiced"));
    assert!(rig.meter("centroid") > 8000.0, "white noise centroid {}", rig.meter("centroid"));
}

#[test]
fn the_analyzer_finds_mud_and_the_floor() {
    // Noise with a boom (an octave band at 300 Hz lifted) against plain noise: mud goes up by about the boost.
    let plain = noise(0.1, 3.0, 5);
    let boomy: Vec<f32> = {
        let low = bandpassed(&plain, 300.0);
        plain.iter().zip(low.iter()).map(|(x, l)| x + 2.0 * l).collect()
    };
    let flat = analysed(&plain).meter("mud");
    let muddy = analysed(&boomy).meter("mud");
    assert!(muddy - flat > 4.0, "mud {flat} → {muddy}");

    // Bursts over a quiet floor: the floor is the quiet part, playing is the bursts' share.
    let quiet = noise(0.001, 6.0, 7);
    let loud = noise(0.2, 6.0, 8);
    let x: Vec<f32> = (0..quiet.len()).map(|i| if (i / (SR as usize / 2)) % 2 == 0 { loud[i] } else { quiet[i] }).collect();
    let rig = analysed(&x);
    let floor = rig.meter("floor");
    assert!((floor - 10.0 * (0.001f32 * 0.001 / 3.0).log10()).abs() < 6.0, "floor {floor}");
    assert!((rig.meter("playing") - 50.0).abs() < 20.0, "playing {}", rig.meter("playing"));
}

/// A rough octave band around `hz` (two one-pole sections each way): enough to lift a region.
fn bandpassed(x: &[f32], hz: f32) -> Vec<f32> {
    let lp = |x: &[f32], hz: f32| {
        let a = 1.0 - (-2.0 * PI * hz / SR).exp();
        let mut y = 0.0;
        x.iter().map(|v| { y += a * (v - y); y }).collect::<Vec<f32>>()
    };
    let high = lp(&lp(x, hz * 1.41), hz * 1.41);
    let low = lp(&lp(x, hz / 1.41), hz / 1.41);
    high.iter().zip(low.iter()).map(|(h, l)| h - l).collect()
}

/// The analyzer's per-window measures against librosa's on the same windows of real speech (golden data:
/// scripts/research/librosa/golden_analyzer.py → tests/fixtures/analyzer-golden.json).
#[test]
fn the_analyzer_measures_what_librosa_measures() {
    use crate::fx::analyzer::{Analyzer, WINDOW};
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests").join("fixtures");
    let golden: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(root.join("analyzer-golden.json")).unwrap()).unwrap();
    let mut reader = hound::WavReader::open(root.join("speech-librispeech-2277.wav")).unwrap();
    let scale = 1.0 / (1u32 << (reader.spec().bits_per_sample - 1)) as f32;
    let y: Vec<f32> = reader.samples::<i32>().map(|s| s.unwrap() as f32 * scale).collect();
    let mut analyzer = Analyzer::default();
    analyzer.prepare(SR, BLOCK, 1);
    let (mut pitched, mut compared, mut agree) = (0, 0, 0);
    for w in golden["windows"].as_array().unwrap() {
        let start = w["start"].as_u64().unwrap() as usize;
        let m = analyzer.measure_frame(&y[start..start + WINDOW]).unwrap();
        let near = |ours: f32, theirs: f64, rel: f32, abs: f32, what: &str| {
            let theirs = theirs as f32;
            assert!((ours - theirs).abs() <= abs.max(rel * theirs.abs()), "window at {start}: {what} {ours} vs librosa {theirs}");
        };
        near(m.centroid, w["centroid"].as_f64().unwrap(), 0.002, 0.5, "centroid");
        near(m.rolloff, w["rolloff"].as_f64().unwrap(), 0.0, SR / WINDOW as f32 + 0.1, "roll-off");
        near(m.flatness, w["flatness"].as_f64().unwrap(), 0.01, 1e-6, "flatness");
        near(m.mud, w["mud"].as_f64().unwrap(), 0.0, 0.02, "mud");
        near(m.harsh, w["harsh"].as_f64().unwrap(), 0.0, 0.02, "harshness");
        if let Some(hz) = m.pitch {
            pitched += 1;
            let theirs = w["yin"].as_f64().unwrap() as f32;
            if theirs.is_finite() {
                compared += 1;
                if (hz - theirs).abs() <= 0.01 * theirs {
                    agree += 1;
                } else {
                    println!("window at {start}: pitch {hz:.1} vs librosa {theirs:.1}");
                }
            }
        }
    }
    println!("analyzer vs librosa: {} windows, {pitched} pitched, {agree} of {compared} pitches within 1 %", golden["windows"].as_array().unwrap().len());
    assert!(pitched > 20 && compared == pitched);
    assert_eq!(agree, compared, "pitch agrees on {agree} of {compared}");
}
