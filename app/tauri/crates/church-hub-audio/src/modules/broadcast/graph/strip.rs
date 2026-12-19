//! A channel's mixer part: trim and polarity, delay (time alignment plus latency compensation) before the
//! inserts; fader and the on-air fade after them; peaks at both ends. Every gain change is smoothed, so moving a
//! fader or opening a channel never clicks.

use super::super::config::{StripParams, OFF_DB};
use church_hub_hostfx::dsp::{coefficient, db, DelayLine};

/// Longest time alignment plus latency compensation a channel takes.
pub const MAX_DELAY_SECONDS: f32 = 0.5;
/// Opening or closing a channel settles in about 30 ms.
const OPEN_SECONDS: f32 = 0.006;
/// Trim and fader moves settle in about 10 ms.
const GAIN_SECONDS: f32 = 0.003;

pub struct Strip {
    sample_rate: f32,
    trim: f32,
    fader: f32,
    delay: usize,
    line: DelayLine,
    trim_now: f32,
    fader_now: f32,
    pub open: bool,
    on_air: f32,
    gain_coefficient: f32,
    open_coefficient: f32,
    pub peak_in: f32,
    pub peak_out: f32,
    /// Sum of squares before the inserts, and over how many frames.
    pub power_in: f32,
    pub power_frames: usize,
}

impl Strip {
    pub fn new(sample_rate: f32) -> Self {
        Self {
            sample_rate,
            trim: 1.0,
            fader: 1.0,
            delay: 0,
            line: DelayLine::new((MAX_DELAY_SECONDS * sample_rate) as usize + 1),
            trim_now: 1.0,
            fader_now: 1.0,
            open: false,
            on_air: 0.0,
            gain_coefficient: coefficient(GAIN_SECONDS, sample_rate),
            open_coefficient: coefficient(OPEN_SECONDS, sample_rate),
            peak_in: 0.0,
            peak_out: 0.0,
            power_in: 0.0,
            power_frames: 0,
        }
    }

    /// New settings; `compensation` is the extra delay (frames) that lines this channel's inserts up with the
    /// slowest channel's. `jump`: take them at once (a new graph, before it plays).
    pub fn set(&mut self, params: &StripParams, compensation: usize, jump: bool) {
        self.trim = db(params.trim_db) * if params.invert { -1.0 } else { 1.0 };
        self.fader = fader_gain(params.fader_db);
        let max_delay = self
            .line
            .capacity()
            .min((MAX_DELAY_SECONDS * self.sample_rate) as usize);
        self.delay = ((params.delay_ms.max(0.0) * 0.001 * self.sample_rate).round() as usize
            + compensation)
            .min(max_delay);
        if jump {
            self.trim_now = self.trim;
            self.fader_now = self.fader;
        }
    }

    /// Before the inserts: reads `source` of the interleaved `input` (`stride` channels a frame), trimmed and
    /// delayed, into `out`.
    pub fn input(&mut self, input: &[f32], stride: usize, source: usize, out: &mut [f32]) {
        let (mut peak, mut power) = (0.0f32, 0.0f32);
        for (i, y) in out.iter_mut().enumerate() {
            self.trim_now = self.trim + (self.trim_now - self.trim) * self.gain_coefficient;
            let x = input.get(i * stride + source).copied().unwrap_or(0.0) * self.trim_now;
            self.line.write(x);
            *y = if self.delay == 0 {
                x
            } else {
                self.line.read(self.delay + 1)
            };
            peak = peak.max(y.abs());
            power += *y * *y;
        }
        self.peak_in = self.peak_in.max(peak);
        self.power_in += power;
        self.power_frames += out.len();
    }

    /// After the inserts: the fader and the on-air fade, in place.
    pub fn output(&mut self, data: &mut [f32]) {
        let open = if self.open { 1.0 } else { 0.0 };
        let mut peak = 0.0f32;
        for x in data.iter_mut() {
            self.fader_now = self.fader + (self.fader_now - self.fader) * self.gain_coefficient;
            self.on_air = open + (self.on_air - open) * self.open_coefficient;
            *x *= self.fader_now * self.on_air;
            peak = peak.max(x.abs());
        }
        self.peak_out = self.peak_out.max(peak);
    }

    /// Opens or closes at once (a new graph taking over, so a structural change doesn't dip the channel).
    pub fn jump_open(&mut self, open: bool) {
        self.open = open;
        self.on_air = if open { 1.0 } else { 0.0 };
    }

    /// The on-air gain now (0 closed … 1 open).
    pub fn on_air(&self) -> f32 {
        self.on_air
    }
}

/// A fader's gain: 0 at or below `OFF_DB`.
pub fn fader_gain(db_value: f32) -> f32 {
    if db_value <= OFF_DB {
        0.0
    } else {
        db(db_value)
    }
}
