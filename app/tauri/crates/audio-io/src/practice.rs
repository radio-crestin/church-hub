//! The practice mixer's USB card (`practice`): the null device's clock with a band on its inputs, so recording,
//! playback and analysis have something real to work on without hardware. Every input plays its own part of the
//! same song at 100 bpm (drums, bass, keys, guitar, voices, room), worked out from the stream position alone, so
//! it is the same on every run; its outputs are discarded.

use std::f32::consts::TAU;

pub const PRACTICE_DEVICE_ID: &str = "practice";

const BPM: f32 = 100.0;
/// A-minor-ish progression: the bass notes of four bars, in Hz.
const ROOTS: [f32; 4] = [55.0, 43.65, 65.41, 49.0];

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

/// One sample of input `c` at `frame`.
pub(crate) fn sample(c: usize, frame: u64, sample_rate: u32) -> f32 {
    let rate = sample_rate as f32;
    let beat_frames = (rate * 60.0 / BPM) as u64;
    let beat = frame / beat_frames;
    let in_beat = (frame % beat_frames) as f32 / rate;
    let bar = (beat / 4) as usize;
    let root = ROOTS[bar % ROOTS.len()];
    let t = frame as f32 / rate;
    // A little apart per copy, so two voices or two keys aren't the same signal.
    let detune = 1.0 + (c % 8) as f32 * 0.003;
    let level = |db: f32| 10f32.powf(db / 20.0);
    match part_of(c) {
        Part::Kick => {
            let pitch = 50.0 + 60.0 * (-in_beat * 30.0).exp();
            level(-10.0) * (TAU * pitch * in_beat).sin() * (-in_beat * 8.0).exp()
        }
        Part::Snare if beat % 2 == 1 => {
            let body = (TAU * 190.0 * in_beat).sin() * (-in_beat * 25.0).exp();
            level(-12.0) * (0.5 * body + noise(frame ^ 0x51) * (-in_beat * 18.0).exp())
        }
        Part::Snare => level(-60.0) * noise(frame ^ 0x52),
        Part::HiHat => {
            let eighth = (rate * 30.0 / BPM) as u64;
            let since = (frame % eighth) as f32 / rate;
            level(-22.0) * noise(frame ^ (c as u64) << 8) * (-since * 60.0).exp()
        }
        Part::Bass => {
            let note = root * if beat % 4 == 3 { 1.5 } else { 1.0 };
            level(-14.0) * ((TAU * note * t).sin() * 0.8 + (TAU * note * 2.0 * t).sin() * 0.2)
        }
        Part::Keys => {
            let chord = [2.0, 2.0 * 1.189, 2.0 * 1.498];
            let swell = 0.6 + 0.4 * (TAU * t / (240.0 / BPM)).sin().abs();
            level(-20.0)
                * swell
                * chord
                    .iter()
                    .map(|k| (TAU * root * k * detune * t).sin())
                    .sum::<f32>()
                / 3.0
        }
        Part::Guitar => {
            let strum = (TAU * root * 4.0 * detune * t).sin().signum() * 0.3
                + (TAU * root * 3.0 * detune * t).sin() * 0.7;
            level(-18.0) * strum * (-in_beat * 3.0).exp()
        }
        Part::Voice => {
            // Phrases of three bars, a bar's breath between them.
            if bar % 4 == 3 {
                return level(-70.0) * noise(frame ^ c as u64);
            }
            let vibrato = 1.0 + 0.006 * (TAU * 5.5 * t).sin();
            let note = root * 4.0 * [1.0, 1.189, 1.335, 1.498][(beat % 4) as usize] * detune;
            let phase = TAU * note * vibrato * t;
            level(-16.0)
                * (phase.sin() * 0.7 + (2.0 * phase).sin() * 0.2 + (3.0 * phase).sin() * 0.1)
        }
        Part::Room => level(-40.0) * noise(frame ^ (c as u64) << 16),
    }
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
    fn the_same_position_gives_the_same_sample() {
        assert_eq!(sample(9, 123_456, 48_000), sample(9, 123_456, 48_000));
        assert_ne!(sample(8, 123_456, 48_000), sample(9, 123_456, 48_000));
    }
}
