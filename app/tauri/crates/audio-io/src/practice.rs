//! The practice mixer's USB card (`practice`): the null device's clock with a band on its inputs, so recording,
//! playback and analysis have something real to work on without hardware. Every input plays its own part of the
//! same song at 100 bpm (drums, bass, keys, guitar, voices, room), worked out from the stream position alone, so
//! it is the same on every run; its outputs are discarded. `set_inputs` makes each input a mix of the parts instead:
//! what the practice console's routing and faders send there.

use crate::null::Sound;
use crate::planar::Planar;
use std::f32::consts::TAU;
use std::sync::RwLock;

pub const PRACTICE_DEVICE_ID: &str = "practice";

const BPM: f64 = 100.0;
/// A-minor-ish progression: the bass notes of four bars, in Hz.
const ROOTS: [f64; 4] = [55.0, 43.65, 65.41, 49.0];

/// Each part's level, 10^(dB / 20) worked out once (the realtime thread takes no `powf`).
const KICK: f32 = 0.316_227_77; // -10 dB
const SNARE: f32 = 0.251_188_64; // -12 dB
const SNARE_BLEED: f32 = 0.001; // -60 dB
const HIHAT: f32 = 0.079_432_82; // -22 dB
const BASS: f32 = 0.199_526_23; // -14 dB
const KEYS: f32 = 0.1; // -20 dB
const GUITAR: f32 = 0.125_892_54; // -18 dB
const VOICE: f32 = 0.158_489_32; // -16 dB
const BREATH: f32 = 0.000_316_227_77; // -70 dB
const ROOM: f32 = 0.01; // -40 dB

#[derive(Clone, Copy)]
enum Part {
    Kick,
    Snare,
    HiHat,
    Bass,
    Keys,
    Guitar,
    Voice,
    Room,
}

/// The parts the band has.
pub const PARTS: usize = 32;

/// One input's sound: the parts it carries, each with its gain; none, silence.
pub type Mix = Vec<(usize, f32)>;

/// What each input carries; empty, input n is part n.
static INPUTS: RwLock<Vec<Mix>> = RwLock::new(Vec::new());

/// What each input carries from the next block on; none given, input n is part n again. A part past the last is refused.
pub fn set_inputs(inputs: Vec<Mix>) -> Result<(), String> {
    if let Some((part, _)) = inputs.iter().flatten().find(|(part, _)| *part >= PARTS) {
        return Err(format!("the band has parts 0-{}, not {part}", PARTS - 1));
    }
    *INPUTS.write().unwrap_or_else(|e| e.into_inner()) = inputs;
    Ok(())
}

/// One block of every input, from `position`.
pub(crate) fn fill(input: &mut Planar, frames: usize, position: u64, sample_rate: u32) {
    let inputs = INPUTS.read().unwrap_or_else(|e| e.into_inner());
    if inputs.is_empty() {
        for c in 0..input.channels {
            for (f, s) in input.channel_mut(c, frames).iter_mut().enumerate() {
                *s = sample(c, position + f as u64, sample_rate);
            }
        }
        return;
    }
    for c in 0..input.channels {
        let mix = inputs.get(c).map_or(&[][..], |mix| mix);
        for (f, s) in input.channel_mut(c, frames).iter_mut().enumerate() {
            *s = mix
                .iter()
                .map(|(part, gain)| gain * sample(*part, position + f as u64, sample_rate))
                .sum::<f32>()
                .clamp(-1.0, 1.0);
        }
    }
}

/// The part input `c` (0-based) plays: the first eight a band's usual order, then voices and keys again, the
/// last eight the room.
fn part_of(c: usize) -> Part {
    match c {
        0 => Part::Kick,
        1 => Part::Snare,
        2 | 3 => Part::HiHat,
        4 => Part::Bass,
        5 | 6 => Part::Keys,
        7 => Part::Guitar,
        8..=15 => Part::Voice,
        16..=23 if c.is_multiple_of(2) => Part::Keys,
        16..=23 => Part::Guitar,
        _ => Part::Room,
    }
}

/// A cheap hash to noise: the same position always gives the same sample.
fn noise(n: u64) -> f32 {
    let mut x = n.wrapping_mul(0x9E37_79B9_7F4A_7C15);
    x ^= x >> 29;
    x = x.wrapping_mul(0xBF58_476D_1CE4_E5B9);
    x ^= x >> 32;
    (x as u32 as f32 / u32::MAX as f32) * 2.0 - 1.0
}

/// The angle of `cycles` turns, its whole turns dropped in f64, so a tone stays exact hours into a stream (an f32
/// time loses the phase within minutes).
fn angle(cycles: f64) -> f32 {
    (std::f64::consts::TAU * cycles.fract()) as f32
}

/// One sample of input `c` at `frame`.
pub(crate) fn sample(c: usize, frame: u64, sample_rate: u32) -> f32 {
    let rate = sample_rate as f64;
    let beat_frames = (rate * 60.0 / BPM) as u64;
    let beat = frame / beat_frames;
    let in_beat = ((frame % beat_frames) as f64 / rate) as f32;
    let bar = (beat / 4) as usize;
    let root = ROOTS[bar % ROOTS.len()];
    let t = frame as f64 / rate;
    // A little apart per copy, so two voices or two keys aren't the same signal.
    let detune = 1.0 + (c % 8) as f64 * 0.003;
    match part_of(c) {
        Part::Kick => {
            let pitch = 50.0 + 60.0 * (-in_beat * 30.0).exp();
            KICK * (TAU * pitch * in_beat).sin() * (-in_beat * 8.0).exp()
        }
        Part::Snare if beat % 2 == 1 => {
            let body = (TAU * 190.0 * in_beat).sin() * (-in_beat * 25.0).exp();
            SNARE * (0.5 * body + noise(frame ^ 0x51) * (-in_beat * 18.0).exp())
        }
        Part::Snare => SNARE_BLEED * noise(frame ^ 0x52),
        Part::HiHat => {
            let eighth = (rate * 30.0 / BPM) as u64;
            let since = ((frame % eighth) as f64 / rate) as f32;
            HIHAT * noise(frame ^ (c as u64) << 8) * (-since * 60.0).exp()
        }
        Part::Bass => {
            let note = root * if beat % 4 == 3 { 1.5 } else { 1.0 };
            BASS * (angle(note * t).sin() * 0.8 + angle(note * 2.0 * t).sin() * 0.2)
        }
        Part::Keys => {
            let chord = [2.0, 2.0 * 1.189, 2.0 * 1.498];
            let swell = 0.6 + 0.4 * angle(t * BPM / 240.0).sin().abs();
            KEYS * swell
                * chord
                    .iter()
                    .map(|k| angle(root * k * detune * t).sin())
                    .sum::<f32>()
                / 3.0
        }
        Part::Guitar => {
            let strum = angle(root * 4.0 * detune * t).sin().signum() * 0.3
                + angle(root * 3.0 * detune * t).sin() * 0.7;
            GUITAR * strum * (-in_beat * 3.0).exp()
        }
        Part::Voice => {
            // Phrases of three bars, a bar's breath between them.
            if bar % 4 == 3 {
                return BREATH * noise(frame ^ c as u64);
            }
            let note = root * 4.0 * [1.0, 1.189, 1.335, 1.498][(beat % 4) as usize] * detune;
            // Vibrato of ±0.6 % at 5.5 Hz, as a phase swing (0.006 × note / 5.5 radians).
            let vibrato = (0.006 * note / 5.5) as f32 * angle(5.5 * t).sin();
            let phase = angle(note * t) + vibrato;
            VOICE * (phase.sin() * 0.7 + (2.0 * phase).sin() * 0.2 + (3.0 * phase).sin() * 0.1)
        }
        Part::Room => ROOM * noise(frame ^ (c as u64) << 16),
    }
}

/// The band on every input.
pub(crate) fn band(sample_rate: u32) -> Sound {
    Box::new(move |input, position, frames| fill(input, frames, position, sample_rate))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rms(c: usize) -> f32 {
        let n = 48_000 * 4;
        let sum: f32 = (0..n).map(|f| sample(c, f, 48_000).powi(2)).sum();
        (sum / n as f32).sqrt()
    }

    #[test]
    fn every_input_plays_and_stays_below_full_scale() {
        for c in 0..32 {
            let level = rms(c);
            assert!(level > 0.001 && level < 0.5, "input {c}: rms {level}");
            for f in 0..48_000 {
                assert!(sample(c, f, 48_000).abs() <= 1.0);
            }
        }
    }

    #[test]
    fn the_levels_are_their_decibels() {
        let levels = [
            (KICK, -10.0),
            (SNARE, -12.0),
            (SNARE_BLEED, -60.0),
            (HIHAT, -22.0),
            (BASS, -14.0),
            (KEYS, -20.0),
            (GUITAR, -18.0),
            (VOICE, -16.0),
            (BREATH, -70.0),
            (ROOM, -40.0),
        ];
        for (level, db) in levels {
            assert!(
                (level - 10f32.powf(db / 20.0)).abs() < 1e-6 * level.max(1e-3),
                "{db} dB"
            );
        }
    }

    /// The level and roughness (RMS of the step between samples) of one 4-bar loop of input `c` from `start`.
    fn loop_stats(c: usize, start: u64) -> (f32, f32) {
        let n = 28_800 * 16;
        let (mut sum, mut steps, mut last) = (0.0f64, 0.0f64, sample(c, start, 48_000));
        for f in start..start + n {
            let s = sample(c, f, 48_000);
            sum += (s as f64).powi(2);
            steps += ((s - last) as f64).powi(2);
            last = s;
        }
        (
            ((sum / n as f64).sqrt()) as f32,
            ((steps / n as f64).sqrt()) as f32,
        )
    }

    #[test]
    fn an_hour_in_it_sounds_like_the_start() {
        // 375 loops of 4 bars at 100 bpm: exactly an hour at 48 kHz.
        let hour = 28_800 * 16 * 375;
        for c in [4, 5, 7, 8, 12, 16, 17] {
            let (level, rough) = loop_stats(c, 0);
            let (level_later, rough_later) = loop_stats(c, hour);
            assert!(
                (level_later / level - 1.0).abs() < 0.05,
                "input {c}: level {level} → {level_later}"
            );
            assert!(
                (rough_later / rough - 1.0).abs() < 0.05,
                "input {c}: roughness {rough} → {rough_later}"
            );
        }
    }

    #[test]
    fn the_same_position_gives_the_same_sample() {
        assert_eq!(sample(9, 123_456, 48_000), sample(9, 123_456, 48_000));
        assert_ne!(sample(8, 123_456, 48_000), sample(9, 123_456, 48_000));
    }
}
