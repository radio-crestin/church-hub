//! What a room mic hears: music or not. Sung notes hold their pitch from one 40 ms frame to the next, and speech
//! dips between syllables, so a 2 s window is music when its pitch mostly holds and its 300 Hz-3 kHz envelope seldom
//! falls 15 dB under its loud end. It works on the audio brought down to about 16 kHz.

use church_hub_hostfx::dsp::{Svf, SvfMode};

const STEADY_MUSIC: f32 = 0.4;
const DIPS_MUSIC: f32 = 0.1;
const ENVELOPES_PER_WINDOW: usize = 200;

pub struct RoomEar {
    decimate: [Svf; 2],
    factor: usize,
    phase: usize,
    rate: f32,
    high_pass: Svf,
    low_pass: Svf,
    env_samples: usize,
    env_sum: f32,
    env_count: usize,
    envelope: Vec<f32>,
    scratch: Vec<f32>,
    frame: Vec<f32>,
    frame_len: usize,
    lags: (usize, usize),
    last_pitch: f32,
    pairs: u32,
    steady: u32,
    /// The last full window: music or not.
    pub music: bool,
}

impl RoomEar {
    pub fn new(sample_rate: f32) -> Self {
        let factor = (sample_rate / 16_000.0).round().max(1.0) as usize;
        let rate = sample_rate / factor as f32;
        let anti_alias = Svf::new(SvfMode::LowPass, 0.375 * rate, 0.707, 0.0, sample_rate);
        let frame_len = (0.04 * rate) as usize;
        Self {
            decimate: [anti_alias, anti_alias],
            factor,
            phase: 0,
            rate,
            high_pass: Svf::new(SvfMode::HighPass, 300.0, 0.707, 0.0, rate),
            low_pass: Svf::new(SvfMode::LowPass, 3000.0, 0.707, 0.0, rate),
            env_samples: (0.01 * rate) as usize,
            env_sum: 0.0,
            env_count: 0,
            envelope: Vec::with_capacity(ENVELOPES_PER_WINDOW),
            scratch: vec![0.0; ENVELOPES_PER_WINDOW],
            frame: Vec::with_capacity(frame_len),
            frame_len,
            // 800 Hz down to 80 Hz.
            lags: ((rate / 800.0) as usize, (rate / 80.0) as usize),
            last_pitch: 0.0,
            pairs: 0,
            steady: 0,
            music: false,
        }
    }

    pub fn push(&mut self, audio: impl Iterator<Item = f32>) {
        for x in audio {
            let first = self.decimate[0].process(x);
            let y = self.decimate[1].process(first);
            self.phase += 1;
            if self.phase == self.factor {
                self.phase = 0;
                self.sample(y);
            }
        }
    }

    fn sample(&mut self, y: f32) {
        self.frame.push(y);
        if self.frame.len() == self.frame_len {
            let pitch = self.pitch();
            self.pairs += 1;
            if pitch > 0.0
                && self.last_pitch > 0.0
                && (pitch - self.last_pitch).abs() / self.last_pitch < 0.03
            {
                self.steady += 1;
            }
            self.last_pitch = pitch;
            self.frame.clear();
        }
        let band = self.low_pass.process(self.high_pass.process(y));
        self.env_sum += band * band;
        self.env_count += 1;
        if self.env_count == self.env_samples {
            self.envelope
                .push(10.0 * (self.env_sum / self.env_samples as f32 + 1e-18).log10());
            self.env_sum = 0.0;
            self.env_count = 0;
            if self.envelope.len() == ENVELOPES_PER_WINDOW {
                self.finish_window();
            }
        }
    }

    /// The frame's pitch by autocorrelation, or 0 when it isn't clearly voiced.
    fn pitch(&self) -> f32 {
        let x = &self.frame;
        let energy: f32 = x.iter().map(|v| v * v).sum();
        if energy < 1e-9 {
            return 0.0;
        }
        let (mut best, mut best_lag) = (f32::MIN, 0);
        for lag in self.lags.0..=self.lags.1.min(x.len() - 1) {
            let ac: f32 = x[..x.len() - lag]
                .iter()
                .zip(&x[lag..])
                .map(|(a, b)| a * b)
                .sum();
            if ac > best {
                best = ac;
                best_lag = lag;
            }
        }
        if best > 0.4 * energy {
            self.rate / best_lag as f32
        } else {
            0.0
        }
    }

    fn finish_window(&mut self) {
        self.scratch.copy_from_slice(&self.envelope);
        self.scratch.sort_unstable_by(|a, b| a.total_cmp(b));
        let loud = self.scratch[ENVELOPES_PER_WINDOW * 9 / 10];
        let dips = self.envelope.iter().filter(|&&e| e < loud - 15.0).count() as f32
            / ENVELOPES_PER_WINDOW as f32;
        let steady = self.steady as f32 / self.pairs.max(1) as f32;
        self.music = steady > STEADY_MUSIC && dips < DIPS_MUSIC;
        self.envelope.clear();
        self.pairs = 0;
        self.steady = 0;
    }
}
