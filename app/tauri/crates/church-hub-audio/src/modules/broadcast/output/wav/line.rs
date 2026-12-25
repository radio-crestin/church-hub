//! The last seconds of the feed on one line of time: frame n belongs to one moment of this computer's clock, whoever
//! asks for it and whenever.

use super::clock_lock::ClockLock;
use super::{FEED_RATE, HOLD};
use crate::modules::broadcast::model::now_ms;
use std::sync::{Condvar, Mutex};
use std::time::{Duration, Instant};

/// Frames kept: a caller further behind than this has lost its place.
const KEPT: u64 = 3 * FEED_RATE as u64;
const HOLD_FRAMES: u64 = HOLD.as_millis() as u64 * FEED_RATE as u64 / 1_000;

pub struct Line {
    sound: Mutex<Sound>,
    more: Condvar,
}

struct Sound {
    clock: ClockLock,
    frames: Vec<[f32; 2]>,
    /// Frames made so far; the first `HOLD_FRAMES` are silence, so a caller has its hold from the start.
    made: u64,
    /// Seconds of the card's sound given to the feed, by the card's own count.
    card_s: f64,
}

/// Where a caller starts, and when the sound there reached the feed (epoch ms).
pub struct Start {
    pub frame: u64,
    pub at_ms: f64,
}

pub enum Next {
    /// Nothing new within the wait.
    Nothing,
    Read(u64),
    /// The caller is so far behind that what it needs next is gone.
    Lost,
}

impl Line {
    pub fn new() -> Self {
        Self {
            sound: Mutex::new(Sound {
                clock: ClockLock::new(),
                frames: vec![[0.0; 2]; KEPT as usize],
                made: HOLD_FRAMES,
                card_s: 0.0,
            }),
            more: Condvar::new(),
        }
    }

    pub fn stretch(&self) -> f64 {
        self.sound.lock().expect("feed line").clock.stretch()
    }

    pub fn card_ppm(&self) -> f64 {
        self.sound.lock().expect("feed line").clock.card_ppm()
    }

    /// How far the card's own count of its sound has run ahead of this computer's clock since the feed began, in ms.
    /// Whoever plays the card without a correction (OBS's own input) is that far off by now.
    pub fn card_ahead_ms(&self) -> f64 {
        let sound = self.sound.lock().expect("feed line");
        let made_s = (sound.made - HOLD_FRAMES) as f64 / FEED_RATE;
        (sound.card_s - made_s) * 1_000.0
    }

    /// The next frames of the feed, made of `card_s` seconds of the card's sound.
    pub fn append(&self, stereo: &[f32], card_s: f64) {
        let mut sound = self.sound.lock().expect("feed line");
        sound.card_s += card_s;
        for frame in stereo.as_chunks::<2>().0 {
            sound.put(*frame);
        }
        let made = sound.made - HOLD_FRAMES;
        let off = sound.clock.block(Instant::now(), made);
        if off != 0 {
            log::warn!(
                "broadcast feed: the card's sound jumped by {} ms, made up for",
                off / 48
            );
        }
        // Sound that got lost here is no drift of the card's clock.
        sound.card_s += off as f64 / FEED_RATE;
        for _ in 0..off {
            sound.put([0.0; 2]);
        }
        // Too many: the last ones are written over, and callers wait for what comes after them.
        sound.made -= off.min(0).unsigned_abs().min(made);
        self.more.notify_all();
    }

    /// The hold before now, for a caller that joins; none before the card's first sound.
    pub fn start(&self) -> Option<Start> {
        let sound = self.sound.lock().expect("feed line");
        let now = Instant::now();
        // `HOLD_FRAMES` ahead of the card's own count, and as many back for the hold.
        let frame = sound.clock.frame_at(now)?.min(sound.made);
        Some(Start {
            frame,
            at_ms: now_ms() as f64 - HOLD.as_secs_f64() * 1_000.0,
        })
    }

    /// The frames from `from` on, as WAV samples into `out`.
    pub fn read(&self, from: u64, wait: Duration, out: &mut Vec<u8>) -> Next {
        let sound = self.sound.lock().expect("feed line");
        let (sound, _) = self
            .more
            .wait_timeout_while(sound, wait, |sound| sound.made <= from)
            .expect("feed line");
        if sound.made <= from {
            return Next::Nothing;
        }
        if sound.made - from > KEPT {
            return Next::Lost;
        }
        for frame in from..sound.made {
            for sample in sound.frames[(frame % KEPT) as usize] {
                out.extend(sample.to_le_bytes());
            }
        }
        Next::Read(sound.made)
    }
}

impl Sound {
    fn put(&mut self, frame: [f32; 2]) {
        self.frames[(self.made % KEPT) as usize] = frame;
        self.made += 1;
    }
}
