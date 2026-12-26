//! Cards with clocks of their own read at a master's pace, on made-up time: hours go by as fast as they are worked
//! out. Each card plays a tone, and what is read of it is held against a clean one.

use crate::block::Block;
use crate::clock::{Pulse, PulseReader};
use crate::clocked_tap::{ClockedReader, ClockedTap};
use std::f64::consts::TAU;
use std::sync::atomic::Ordering;

struct Card {
    rate: f64,
    ppm: f64,
    /// Frames it hands over at a time, and the latest a block comes, in seconds.
    block: usize,
    jitter_s: f64,
    hz: f64,
    given: u64,
    tap: Option<ClockedTap>,
    reader: ClockedReader,
}

/// A number from 0 to 1, the same for the same `n`.
fn chance(n: u64) -> f64 {
    let x = n.wrapping_mul(0x9E37_79B9_7F4A_7C15);
    ((x ^ (x >> 31)).wrapping_mul(0xBF58_476D_1CE4_E5B9) >> 40) as f64 / (1u64 << 24) as f64
}

impl Card {
    fn new(master_rate: u32, frames: usize, rate: u32, ppm: f64, block: usize) -> Self {
        let (tap, reader) = ClockedTap::new(1, rate, master_rate, frames);
        Self {
            rate: f64::from(rate),
            ppm,
            block,
            jitter_s: 0.003,
            hz: f64::from(rate) / 48.0 * 0.997,
            given: 0,
            tap: Some(tap),
            reader,
        }
    }

    /// Hands over the blocks that came by `now_s`.
    fn give(&mut self, now_s: f64) {
        loop {
            let end = self.given + self.block as u64;
            let late_s = self.jitter_s * chance(end).powi(4);
            let at_s = end as f64 / (self.rate * (1.0 + self.ppm * 1e-6)) + late_s;
            let Some(tap) = self.tap.as_mut().filter(|_| at_s <= now_s) else {
                return;
            };
            let tone: Vec<f32> = (self.given..end)
                .map(|n| ((n as f64 * self.hz / self.rate).fract() * TAU).sin() as f32 * 0.25)
                .collect();
            let mut block = Block {
                input: &[&tone],
                output: &mut [],
                frames: self.block,
                sample_rate: self.rate as u32,
                position: self.given,
            };
            tap.process_at(&mut block, at_s);
            self.given = end;
        }
    }

    /// How long the sound that waits is, in seconds.
    fn waits_s(&self) -> f64 {
        (self.given as f64 - self.reader.at()) / self.rate
    }

    fn underruns(&self) -> u64 {
        self.reader.stats().underruns.load(Ordering::Relaxed)
    }
}

/// The master: `frames` at a time, its reader up to 2 ms behind.
struct Master {
    rate: f64,
    frames: usize,
    given: u64,
    /// Time that went by without a frame, in seconds.
    lost_s: f64,
    pulse: Pulse,
    clock: PulseReader,
}

impl Master {
    fn new(rate: u32, frames: usize) -> Self {
        let (pulse, clock) = Pulse::new(rate);
        Self {
            rate: f64::from(rate),
            frames,
            given: 0,
            lost_s: 0.0,
            pulse,
            clock,
        }
    }

    /// The next block of `card`'s sound, once the master gave a block more.
    fn read(&mut self, cards: &mut [Card]) -> Vec<Vec<f32>> {
        let first = self.given;
        self.given += self.frames as u64;
        let at_s = self.given as f64 / self.rate + self.lost_s;
        let block = Block {
            input: &[],
            output: &mut [],
            frames: self.frames,
            sample_rate: self.rate as u32,
            position: first,
        };
        self.pulse.note(&block, at_s);
        let line = self.clock.read();
        cards
            .iter_mut()
            .map(|card| {
                card.give(at_s + 0.002 * chance(first));
                card.reader.read(line, first, self.frames, &[0]).to_vec()
            })
            .collect()
    }
}

/// What is left of `sound` without its tone near `hz` (which may slide a little), against the tone, in dB.
fn rest_db(sound: &[f32], rate: f64, hz: f64) -> f64 {
    let middle = sound.len() as f64 / 2.0;
    let basis = |i: usize| {
        let t = i as f64 - middle;
        let (sin, cos) = (t * hz / rate * TAU).sin_cos();
        [sin, cos, sin * t / middle, cos * t / middle]
    };
    // The least squares fit of the four, by elimination.
    let mut rows = [[0.0f64; 5]; 4];
    for (i, x) in sound.iter().enumerate() {
        let b = basis(i);
        for (r, row) in rows.iter_mut().enumerate() {
            (0..4).for_each(|c| row[c] += b[r] * b[c]);
            row[4] += b[r] * f64::from(*x);
        }
    }
    for p in 0..4 {
        let pivot = rows[p];
        for (_, row) in rows.iter_mut().enumerate().filter(|(r, _)| *r != p) {
            let k = row[p] / pivot[p];
            (0..5).for_each(|c| row[c] -= k * pivot[c]);
        }
    }
    let (mut tone, mut rest) = (0.0, 0.0);
    for (i, x) in sound.iter().enumerate() {
        let fit: f64 = basis(i)
            .iter()
            .zip(&rows)
            .enumerate()
            .map(|(p, (b, row))| b * row[4] / row[p])
            .sum();
        tone += fit * fit;
        rest += (f64::from(*x) - fit).powi(2);
    }
    10.0 * (rest / tone).log10()
}

#[test]
fn an_hour_of_three_clocks_never_runs_dry_and_waits_no_longer_at_its_end() {
    // Low rates, so the hour is worked out in seconds: the clocks don't care.
    let mut master = Master::new(8_000, 80);
    let mut cards = [
        Card::new(8_000, 80, 8_000, 200.0, 80),
        Card::new(8_000, 80, 8_000, -150.0, 43),
        Card::new(8_000, 80, 7_350, 40.0, 160),
    ];
    let mut waits = [(f64::INFINITY, 0.0f64); 3];
    for block in 0..360_000u64 {
        let _ = master.read(&mut cards);
        if block < 2_000 {
            continue;
        }
        for (card, (least, most)) in cards.iter().zip(&mut waits) {
            *least = least.min(card.waits_s());
            *most = most.max(card.waits_s());
        }
    }
    for (card, (least, most)) in cards.iter().zip(waits) {
        let (ppm, block_s) = (card.reader.stats().ppm(), card.block as f64 / card.rate);
        assert_eq!(card.underruns(), 0, "{} ppm", card.ppm);
        assert!(
            least > 0.0 && most < block_s + 0.02,
            "{} ppm: {least} to {most} s waited",
            card.ppm
        );
        assert!((ppm - card.ppm).abs() < 5.0, "{} read as {ppm}", card.ppm);
    }
}

#[test]
fn a_tone_off_another_cards_clock_stays_clean() {
    let mut master = Master::new(48_000, 480);
    let mut cards = [
        Card::new(48_000, 480, 48_000, 200.0, 480),
        Card::new(48_000, 480, 44_100, -150.0, 441),
        Card::new(48_000, 480, 16_000, 60.0, 160),
    ];
    let mut sound = [Vec::new(), Vec::new(), Vec::new()];
    for _ in 0..6_000 {
        for (all, block) in sound.iter_mut().zip(master.read(&mut cards)) {
            all.extend(block);
        }
    }
    for (card, sound) in cards.iter().zip(&sound) {
        // In within half a second, and never out again: no step is longer than the tone's own.
        let steepest = sound[24_000..]
            .windows(2)
            .map(|w| (w[1] - w[0]).abs())
            .fold(0.0, f32::max);
        let own = 0.25 * TAU * card.hz / 48_000.0;
        assert!(
            f64::from(steepest) < own * 1.01,
            "{} Hz: a click, {steepest}",
            card.rate
        );
        let worst = sound[24_000..]
            .as_chunks::<2_400>()
            .0
            .iter()
            .map(|part| rest_db(part, 48_000.0, card.hz))
            .fold(f64::NEG_INFINITY, f64::max);
        assert!(
            worst < -70.0,
            "{} Hz: {worst} dB beside the tone",
            card.rate
        );
        assert_eq!(card.underruns(), 0);
    }
}

#[test]
fn late_sound_fades_out_and_in_again_and_waits_a_little_longer() {
    let mut master = Master::new(48_000, 480);
    let mut cards = [Card::new(48_000, 480, 48_000, 50.0, 480)];
    let mut sound = Vec::new();
    for block in 0..500 {
        // The card stalls for 100 ms after two seconds, and is gone for good after four.
        cards[0].jitter_s = if (200..210).contains(&block) {
            10.0
        } else {
            0.0
        };
        if block == 400 {
            cards[0].tap = None;
        }
        sound.extend(master.read(&mut cards).remove(0));
    }
    let loud = |blocks: std::ops::Range<usize>| {
        sound[blocks.start * 480..blocks.end * 480]
            .iter()
            .fold(0.0f32, |m, x| m.max(x.abs()))
    };
    assert!(loud(100..200) > 0.24 && loud(230..400) > 0.24);
    assert_eq!((loud(203..209), loud(405..500)), (0.0, 0.0));
    let own = (0.25 * TAU * cards[0].hz / 48_000.0) as f32;
    let steepest = sound
        .windows(2)
        .map(|w| (w[1] - w[0]).abs())
        .fold(0.0, f32::max);
    assert!(
        steepest < own * 1.1,
        "a click: {steepest}, the tone's own {own}"
    );
    assert_eq!(cards[0].underruns(), 1, "a card that is gone is not late");
}

#[test]
fn a_piece_the_master_lost_goes_by_in_a_smooth_fade() {
    let mut master = Master::new(48_000, 480);
    let mut cards = [Card::new(48_000, 480, 48_000, 50.0, 480)];
    let mut sound = Vec::new();
    for block in 0..400 {
        if block == 200 {
            master.lost_s = 0.03;
        }
        sound.extend(master.read(&mut cards).remove(0));
    }
    // What a steady tone hasn't: the fades leave a little, a kink a lot.
    let turn = 2.0 * (TAU * cards[0].hz / 48_000.0).cos() as f32;
    let roughest = sound
        .windows(3)
        .map(|w| (w[0] - turn * w[1] + w[2]).abs())
        .fold(0.0, f32::max);
    assert!(roughest < 1e-3, "a kink: {roughest}");
    assert_eq!(cards[0].underruns(), 1);
}
