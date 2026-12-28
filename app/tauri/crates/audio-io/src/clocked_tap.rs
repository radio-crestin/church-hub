//! A tap on one card read at the pace of another, the master: each card has its own rate and clock, and here an extra
//! card's inputs come out as frames of the master's. The sound waits a little (`hold_s`), as its card hands it over in
//! blocks that may come late, and is stretched by a few millionths so that wait stays the same for hours: which of its
//! frames came with which of the master's is read off both clocks (`ClockLine`), never guessed from how much waits.
//! Sound that doesn't come in time is silence, faded out and in again: the reader never waits for the card.

use crate::block::Block;
use crate::clock::{now_s, ClockLine, Pulse, PulseReader};
use crate::graph::Node;
use crate::resampler::SincResampler;
use crate::tap::{Tap, TapReader, TapSource};
use std::f32::consts::PI;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

/// Frames of the master's a fade takes: 5 ms at 48 kHz.
const FADE: usize = 240;
/// How late a block may come before the card has shown worse, the most its first look may ask for, what each time
/// it came too late adds, and the most it all comes to.
const MIN_MARGIN_S: f64 = 0.004;
const MAX_FIRST_MARGIN_S: f64 = 0.02;
const MARGIN_STEP_S: f64 = 0.005;
const MAX_MARGIN_S: f64 = 0.06;
/// How hard the reading place is pulled to where it should be, per second, and the most that bends the pitch (a
/// sixtieth of a semitone).
const PULL: f64 = 0.2;
const MAX_PULL: f64 = 1e-3;
/// Further off than this, sound was lost on one side: it goes on from the right place, through a fade.
const JUMP_S: f64 = 0.01;

/// What the reader says of its card, for any thread.
#[derive(Default)]
pub struct ClockedStats {
    /// Times the card's sound broke off: it came too late, or a piece of it or of the master's was lost.
    pub underruns: AtomicU64,
    off: AtomicU64,
    hold_s: AtomicU64,
}

impl ClockedStats {
    /// How much faster the card's clock runs than the master's, in parts per million.
    pub fn ppm(&self) -> f64 {
        f64::from_bits(self.off.load(Ordering::Relaxed)) * 1e6
    }

    /// How long the card's sound waits before it is read, in seconds.
    pub fn hold_s(&self) -> f64 {
        f64::from_bits(self.hold_s.load(Ordering::Relaxed))
    }
}

/// The audio-thread end: a graph node that copies every input out and notes when each block came.
pub struct ClockedTap {
    tap: Tap,
    pulse: Pulse,
}

impl ClockedTap {
    /// Taps `inputs` inputs of a card at `rate`, read by a master at `master_rate` in blocks of up to `max_frames`.
    pub fn new(
        inputs: usize,
        rate: u32,
        master_rate: u32,
        max_frames: usize,
    ) -> (ClockedTap, ClockedReader) {
        let inputs = inputs.max(1);
        let (tap, reader) = Tap::new((0..inputs).collect(), TapSource::Input, rate as usize);
        let (pulse, clock) = Pulse::new(rate);
        let resampler = SincResampler::new(inputs, f64::from(rate), f64::from(master_rate));
        let reader = ClockedReader {
            raw: Vec::with_capacity(rate as usize * inputs),
            made: Vec::with_capacity((FADE + max_frames) * inputs),
            fade: (0..FADE)
                .map(|i| 0.5 - 0.5 * (PI * (i as f32 + 0.5) / FADE as f32).cos())
                .collect(),
            width: 0,
            rate: f64::from(rate),
            half_s: resampler.half() as f64 / f64::from(rate),
            reader,
            clock,
            resampler,
            origin: None,
            lost: 0,
            playing: false,
            margin_s: None,
            stats: Arc::default(),
        };
        (ClockedTap { tap, pulse }, reader)
    }

    /// Runs the block, which came at `at_s`.
    pub(crate) fn process_at(&mut self, block: &mut Block, at_s: f64) {
        self.tap.process(block);
        self.pulse.note(block, at_s);
    }
}

impl Node for ClockedTap {
    fn process(&mut self, block: &mut Block) {
        self.process_at(block, now_s());
    }
}

/// The worker end.
pub struct ClockedReader {
    reader: TapReader,
    clock: PulseReader,
    resampler: SincResampler,
    /// The stream position of the resampler's first frame; none until the clock has settled.
    origin: Option<f64>,
    /// Frames the ring had no room for, as last seen.
    lost: u64,
    playing: bool,
    /// How late a block may come and still be read; none until the clock has settled.
    margin_s: Option<f64>,
    raw: Vec<f32>,
    /// What was read last, `width` wide: the `FADE` frames before this block, then the block.
    made: Vec<f32>,
    width: usize,
    fade: Vec<f32>,
    rate: f64,
    half_s: f64,
    stats: Arc<ClockedStats>,
}

/// Where in the card's sound a block of the master's lies: its first frame, and card frames per frame.
struct Place {
    from: f64,
    step: f64,
}

impl ClockedReader {
    pub fn stats(&self) -> Arc<ClockedStats> {
        self.stats.clone()
    }

    /// Where the next frame read lies in the card's stream.
    #[cfg(test)]
    pub(crate) fn at(&self) -> f64 {
        self.origin.unwrap_or_default() + self.resampler.at()
    }

    /// The card's sound for the `frames` master frames from its stream position `first` on: its inputs `columns`,
    /// interleaved. Silence where there is none.
    pub fn read(
        &mut self,
        master: &ClockLine,
        first: u64,
        frames: usize,
        columns: &[usize],
    ) -> &[f32] {
        self.take();
        self.turn(frames, columns.len());
        let place = self.place(master, first, frames);
        if self.playing {
            self.play(place, frames, columns);
        } else if let Some(place) = place {
            self.join(place, frames, columns);
        }
        self.resampler.trim();
        &self.made[FADE * self.width..]
    }

    /// Takes what the card gave since the last block.
    fn take(&mut self) {
        self.clock.read();
        let lost = self.reader.dropped_frames();
        let from = self.reader.position();
        self.raw.clear();
        self.reader.read_into(&mut self.raw);
        if lost != self.lost {
            // A hole somewhere in what was just read: it starts again after it.
            self.lost = lost;
            self.origin = None;
        } else if self.origin.is_some() {
            self.resampler.feed(&self.raw);
        } else if let Some(from) = from.filter(|_| self.clock.line().settled()) {
            self.origin = Some(from as f64);
            self.resampler.restart();
            self.resampler.feed(&self.raw);
        }
    }

    /// Makes room for a block of `width` inputs after the end of the last one.
    fn turn(&mut self, frames: usize, width: usize) {
        if width == self.width {
            let done = self.made.len() - FADE * width;
            self.made.copy_within(done.., 0);
            self.made.truncate(FADE * width);
        } else {
            self.width = width;
            self.made.clear();
        }
        self.made.resize((FADE + frames) * width, 0.0);
        self.made[FADE * width..].fill(0.0);
    }

    /// Where the block lies, `hold_s` before now; none while either clock isn't known.
    fn place(&mut self, master: &ClockLine, first: u64, frames: usize) -> Option<Place> {
        let line = self.clock.line();
        let origin = self.origin.filter(|_| master.settled())?;
        let margin_s = *self
            .margin_s
            .get_or_insert_with(|| line.jitter_s().clamp(MIN_MARGIN_S, MAX_FIRST_MARGIN_S));
        let hold_s = line.longest_s() + margin_s + self.half_s;
        let at = |frame: u64| line.frame_at(master.time_of(frame as f64) - hold_s) - origin;
        let from = at(first);
        let off = (1.0 + line.off()) / (1.0 + master.off()) - 1.0;
        self.stats.off.store(off.to_bits(), Ordering::Relaxed);
        self.stats.hold_s.store(hold_s.to_bits(), Ordering::Relaxed);
        Some(Place {
            from,
            step: (at(first + frames as u64) - from) / frames as f64,
        })
    }

    /// Reads on; sound that isn't there, or comes from the wrong place by now, fades out.
    fn play(&mut self, place: Option<Place>, frames: usize, columns: &[usize]) {
        let (mut made, mut jump) = (0, false);
        if let Some(place) = place {
            let behind_s = (place.from - self.resampler.at()) / self.rate;
            jump = behind_s.abs() >= JUMP_S;
            let pull = (behind_s * PULL).clamp(-MAX_PULL, MAX_PULL);
            made = self.make(place.step * (1.0 + pull), frames, columns);
            if made < frames && !jump && !self.reader.is_over() {
                let margin_s = self.margin_s.unwrap_or_default() + MARGIN_STEP_S;
                self.margin_s = Some(margin_s.min(MAX_MARGIN_S));
            }
        }
        if made < frames || jump {
            if !self.reader.is_over() {
                self.stats.underruns.fetch_add(1, Ordering::Relaxed);
            }
            self.fade_out(made, frames);
            self.playing = false;
        }
    }

    /// Comes in at the block's place, once all of it is there.
    fn join(&mut self, place: Place, frames: usize, columns: &[usize]) {
        let held = self.resampler.seek(place.from);
        if held
            && self
                .resampler
                .reaches(place.from + place.step * frames as f64)
        {
            self.make(place.step, frames, columns);
            let block = &mut self.made[FADE * self.width..];
            for (frame, gain) in block.chunks_exact_mut(self.width.max(1)).zip(&self.fade) {
                frame.iter_mut().for_each(|x| *x *= gain);
            }
            self.playing = true;
        }
    }

    /// Up to `frames` frames, `step` card frames apart; how many there were.
    fn make(&mut self, step: f64, frames: usize, columns: &[usize]) -> usize {
        for frame in 0..frames {
            if !self.resampler.load() {
                return frame;
            }
            let from = (FADE + frame) * self.width;
            for (x, c) in self.made[from..].iter_mut().zip(columns) {
                *x = self.resampler.sample(*c);
            }
            self.resampler.advance(step);
        }
        frames
    }

    /// Ends the sound after `made` frames of the block: over its last ones, or, when it came to too few of them, over
    /// what was read just before, played back.
    fn fade_out(&mut self, made: usize, frames: usize) {
        let (width, end) = (self.width, FADE + made);
        let back = made + FADE <= frames;
        for (i, gain) in self.fade.iter().rev().enumerate() {
            let (from, to) = if back {
                (end - 1 - i, end + i)
            } else {
                (end - FADE + i, end - FADE + i)
            };
            for c in 0..width {
                self.made[to * width + c] = self.made[from * width + c] * gain;
            }
        }
    }
}
