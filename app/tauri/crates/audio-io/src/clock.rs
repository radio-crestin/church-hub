//! A card's clock against this computer's: when each of its frames came. Every card runs a little fast or slow (tens
//! of parts per million), so whoever plays two of them together asks here which frames belong to one moment.

use crate::block::Block;
use crate::graph::Node;
use std::sync::OnceLock;
use std::time::Instant;

/// How much of the card's sound one look goes over. A block can come late, never early, so a look's earliest counts.
const LOOK_S: f64 = 0.25;
/// Looks the line is drawn through (a minute), and as how many the first guess counts (the card's own rate).
const MEMORY: f64 = 240.0;
const GUESS: f64 = 8.0;
/// A whole look this late, or this early, is no drift: sound was lost on the way, and the line starts again there.
const LOST_S: f64 = 0.004;
/// No card's clock is this far off.
const MAX_OFF: f64 = 1e-3;
/// Marks held for a reader that stalls: a second of the shortest blocks.
const MARKS: usize = 4_096;

/// Seconds of this computer's clock, counted from the first call.
pub(crate) fn now_s() -> f64 {
    static START: OnceLock<Instant> = OnceLock::new();
    START.get_or_init(Instant::now).elapsed().as_secs_f64()
}

/// The stream had given `frame` frames at `at_s`, with a block of `block`.
#[derive(Clone, Copy)]
struct Mark {
    frame: u64,
    block: usize,
    at_s: f64,
}

/// The audio-thread end: notes when each block came.
pub struct Pulse {
    marks: rtrb::Producer<Mark>,
}

/// The other end: the line the marks draw.
pub struct PulseReader {
    marks: rtrb::Consumer<Mark>,
    line: ClockLine,
}

impl Pulse {
    pub fn new(rate: u32) -> (Pulse, PulseReader) {
        // The count starts here, not on the audio thread.
        now_s();
        let (marks, reader) = rtrb::RingBuffer::new(MARKS);
        let line = ClockLine::new(f64::from(rate));
        (
            Pulse { marks },
            PulseReader {
                marks: reader,
                line,
            },
        )
    }

    /// Notes the block, which came at `at_s`. A reader that stalls loses marks, nothing else.
    pub fn note(&mut self, block: &Block, at_s: f64) {
        let _ = self.marks.push(Mark {
            frame: block.position + block.frames as u64,
            block: block.frames,
            at_s,
        });
    }
}

impl Node for Pulse {
    fn process(&mut self, block: &mut Block) {
        self.note(block, now_s());
    }
}

impl PulseReader {
    /// Takes the marks that came since the last call.
    pub fn read(&mut self) -> &ClockLine {
        while let Ok(mark) = self.marks.pop() {
            self.line.mark(mark);
        }
        &self.line
    }

    pub fn line(&self) -> &ClockLine {
        &self.line
    }
}

/// The straight line through a card's frames and the moments they came.
pub struct ClockLine {
    rate: f64,
    /// A frame on the line, when it came, and how much faster than its rate the card runs (0.0001: 100 ppm).
    frame: f64,
    at_s: f64,
    off: f64,
    /// Looks behind the line; none until the first is over.
    looks: f64,
    look_from: f64,
    earliest: f64,
    latest: f64,
    /// The first look's: how much later than its earliest block its latest came.
    jitter_s: f64,
    longest: usize,
}

impl ClockLine {
    fn new(rate: f64) -> Self {
        Self {
            rate,
            frame: 0.0,
            at_s: f64::NAN,
            off: 0.0,
            looks: 0.0,
            look_from: 0.0,
            earliest: f64::INFINITY,
            latest: f64::NEG_INFINITY,
            jitter_s: 0.0,
            longest: 0,
        }
    }

    fn mark(&mut self, mark: Mark) {
        let frame = mark.frame as f64;
        if self.at_s.is_nan() {
            (self.frame, self.at_s, self.look_from) = (frame, mark.at_s, frame);
        }
        let late = mark.at_s - self.time_of(frame);
        self.earliest = self.earliest.min(late);
        self.latest = self.latest.max(late);
        self.longest = self.longest.max(mark.block);
        let seconds = (frame - self.look_from) / self.rate;
        if seconds >= LOOK_S {
            self.look(frame, seconds);
        }
    }

    /// A look is over at `frame`: the line moves to where its earliest block says. The gains are those of a least
    /// squares fit through every look so far, which forgets what is older than `MEMORY`.
    fn look(&mut self, frame: f64, seconds: f64) {
        let error = self.earliest;
        self.at_s = self.time_of(frame);
        self.frame = frame;
        if self.looks == 0.0 {
            self.looks = GUESS;
            self.at_s += error;
            self.jitter_s = self.latest - error;
        } else if error.abs() > LOST_S {
            self.at_s += error;
        } else {
            let n = self.looks;
            self.at_s += error * 2.0 * (2.0 * n - 1.0) / (n * (n + 1.0));
            self.off -= error / seconds * 6.0 / (n * (n + 1.0));
            self.off = self.off.clamp(-MAX_OFF, MAX_OFF);
            self.looks = (n + 1.0).min(MEMORY);
        }
        self.look_from = frame;
        (self.earliest, self.latest) = (f64::INFINITY, f64::NEG_INFINITY);
    }

    /// Whether enough came to say which frame belongs to which moment.
    pub fn settled(&self) -> bool {
        self.looks > 0.0
    }

    /// When the stream had given `frame` frames, in seconds; NaN before the first mark.
    pub fn time_of(&self, frame: f64) -> f64 {
        self.at_s + (frame - self.frame) / (self.rate * (1.0 + self.off))
    }

    /// How many frames the stream had given at `at_s`.
    pub fn frame_at(&self, at_s: f64) -> f64 {
        self.frame + (at_s - self.at_s) * self.rate * (1.0 + self.off)
    }

    /// How much faster than its rate the card runs against this computer's clock (0.0001: 100 ppm).
    pub fn off(&self) -> f64 {
        self.off
    }

    /// The first look's: how much later than its earliest block its latest came.
    pub fn jitter_s(&self) -> f64 {
        self.jitter_s
    }

    /// The longest block so far, in seconds.
    pub fn longest_s(&self) -> f64 {
        self.longest as f64 / self.rate
    }
}
