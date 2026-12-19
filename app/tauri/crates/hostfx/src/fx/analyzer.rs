//! AI analyzer: listens to a channel and reports what it sounds like, for the mixing agent; the audio
//! passes through untouched, so it adds no latency at all (exactly 0 samples, and the output is the input bit for
//! bit). Put it on any broadcast insert slot; its meters are the numbers `broadcast_status` and
//! `broadcast_insert_params` give the agent, live.
//!
//! Every 50 ms it takes the last 2048 samples (mono: the channels' average) and measures what librosa measures
//! offline (ai_mixing.mixcheck, scripts/research/librosa): level, the quiet floor it rests on between phrases,
//! spectral centroid and roll-off, flatness (noise against tone), the mud and harshness band ratios, pitch and how
//! much of the time it is voiced (YIN as librosa 1.0 computes it, on an FFT autocorrelation), and onsets (spectral flux). The tonal measures
//! average over the last second while the channel plays (within 10 dB of its floor they hold still), so an agent
//! reading them now and then gets the sound, not one syllable.
//!
//! Audio thread: everything is allocated in `prepare`; an analysis is three real FFTs (2048, 4096 and its inverse)
//! once every 50 ms: 0.18 % of a core per channel on average (`every_effect_fits_its_cpu_budget`).

use crate::plugin::{AudioBlock, ParamInfo, Params, Plugin, PluginInfo, Preset};
use realfft::num_complex::Complex32;
use realfft::{ComplexToReal, RealFftPlanner, RealToComplex};
use std::sync::Arc;

/// Samples per analysis window (43 ms at 48 kHz).
pub const WINDOW: usize = 2048;
/// The longest period searched is under half the window.
const YIN_HALF: usize = WINDOW / 2;
const YIN_FFT: usize = 2 * WINDOW;
/// Seconds between analyses.
pub const HOP_SECONDS: f32 = 0.05;
const YIN_THRESHOLD: f32 = 0.15;
const VOICED_BELOW: f32 = 0.25;

const AVERAGE: usize = 0;
const LEVEL: usize = 1;
const PEAK: usize = 2;
const FLOOR: usize = 3;
const PLAYING: usize = 4;
const CENTROID: usize = 5;
const ROLLOFF: usize = 6;
const FLATNESS: usize = 7;
const MUD: usize = 8;
const HARSH: usize = 9;
const PITCH: usize = 10;
const VOICED: usize = 11;
const ONSETS: usize = 12;
const CREST: usize = 13;

static PARAMS: [ParamInfo; 14] = [
    ParamInfo::new("average", "Average over", 0.2, 10.0, 1.0, "s").help("How long the tonal measures (centroid, roll-off, flatness, mud, harshness, pitch, voiced, onsets) average over while the channel plays: 0.3 s follows each phrase, 1 s reads a voice, 5 s a whole song's tone."),
    ParamInfo::meter("level", "Level", -120.0, 0.0, "dBFS").help("RMS over the last 0.4 s."),
    ParamInfo::meter("peak", "Peak", -120.0, 0.0, "dBFS").help("The highest sample in the last second."),
    ParamInfo::meter("floor", "Floor", -120.0, 0.0, "dBFS").help("The quiet level it rests on between phrases (noise, bleed): set a gate a little above it."),
    ParamInfo::meter("playing", "Playing", 0.0, 100.0, "%").help("Share of the last few seconds more than 10 dB over the floor: near 0 for an unused mic that only hears bleed (and for a source that never pauses, once the floor has learned its level)."),
    ParamInfo::meter("centroid", "Centroid", 0.0, 20000.0, "Hz").help("Where the energy sits: low for a boomy or dull sound, high for a bright or thin one."),
    ParamInfo::meter("rolloff", "Roll-off", 0.0, 20000.0, "Hz").help("85 % of the energy is under this frequency."),
    ParamInfo::meter("flatness", "Flatness", 0.0, 1.0, "").help("0 for clear tones (a voice, an instrument), towards 1 for noise and hiss."),
    ParamInfo::meter("mud", "Mud", -40.0, 40.0, "dB").help("200-500 Hz over 1-4 kHz. Natural speech sits near +6; much more is boomy, muddy."),
    ParamInfo::meter("harsh", "Harshness", -40.0, 40.0, "dB").help("2-5 kHz over 0.5-2 kHz. Natural speech near -10; near 0 or above is harsh."),
    ParamInfo::meter("pitch", "Pitch", 0.0, 1000.0, "Hz").help("The voice's or instrument's pitch while voiced (average of the last second); 0 when unvoiced."),
    ParamInfo::meter("voiced", "Voiced", 0.0, 100.0, "%").help("Share of the last second with a clear pitch: high for singing and speech, low for drums and noise."),
    ParamInfo::meter("onsets", "Onsets", 0.0, 20.0, "/s").help("Notes, syllables or hits starting per second."),
    ParamInfo::meter("crest", "Crest", 0.0, 40.0, "dB").help("Peak over RMS in the last second: high for drums and plucks, low for pads and compressed sources."),
];

pub static INFO: PluginInfo = PluginInfo {
    id: "ai-analyzer",
    name: "AI analyzer",
    category: "utility",
    description: "Listens to a channel and reports, live, what it sounds like (tone, mud, harshness, pitch, voice, floor, onsets) for the mixing agent; leaves the audio untouched and adds no latency.",
    tags: &["analysis", "meter", "agent", "tone", "pitch", "voice activity", "spectrum", "zero latency"],
    notes: "Insert it on any channel you want the agent to hear: its meters are what broadcast_status reports, every 50 ms. It changes nothing in the sound and adds 0 samples of delay, so the mix's latency and OBS's sync stay as they are. Read mud and harshness against natural speech (+6 and -10 dB), floor for a gate threshold, playing for an unused mic, pitch for a high-pass just under the lowest notes.",
    source: "Ours: the measures librosa makes (spectral centroid, roll-off, flatness, YIN), on realfft (MIT/Apache-2.0).",
    params: &PARAMS,
    presets: &PRESETS,
};

static PRESETS: [Preset; 3] = [
    Preset { name: "Voice", description: "Speech or a singer: reads the voice over about a second", values: &[("average", 1.0)] },
    Preset { name: "Phrase by phrase", description: "Follows each phrase or note: for watching a change you make", values: &[("average", 0.3)] },
    Preset { name: "Whole song", description: "The tone of a whole song or a long passage", values: &[("average", 5.0)] },
];

/// What one window measures (power-weighted, as `ai_mixing.mixcheck` gives librosa its power spectrum).
#[derive(Debug, Clone, Copy)]
pub struct Measures {
    pub centroid: f32,
    pub rolloff: f32,
    pub flatness: f32,
    pub mud: f32,
    pub harsh: f32,
    /// Positive change of the log spectrum from the window before (for onsets).
    pub flux: f32,
    pub pitch: Option<f32>,
}

pub struct Analyzer {
    rate: f32,
    hop: usize,
    /// The last WINDOW samples, oldest first after `ring_at`.
    ring: Vec<f32>,
    ring_at: usize,
    since: usize,
    hann: Vec<f32>,
    frame: Vec<f32>,
    windowed: Vec<f32>,
    spectrum: Vec<Complex32>,
    power: Vec<f32>,
    previous: Vec<f32>,
    fft: Option<Arc<dyn RealToComplex<f32>>>,
    yin_fft: Option<Arc<dyn RealToComplex<f32>>>,
    yin_ifft: Option<Arc<dyn ComplexToReal<f32>>>,
    scratch: Vec<Complex32>,
    yin_a: Vec<f32>,
    yin_sa: Vec<Complex32>,
    yin_r: Vec<f32>,
    yin_prefix: Vec<f64>,
    yin_d: Vec<f32>,
    /// Running state, per hop.
    hop_sum: f64,
    hop_peak: f32,
    level_power: f32,
    peak: f32,
    floor_db: f32,
    floor_primed: bool,
    loud_db: f32,
    playing: f32,
    centroid: f32,
    rolloff: f32,
    flatness: f32,
    mud: f32,
    harsh: f32,
    log_pitch: f32,
    voiced: f32,
    onsets: f32,
    flux_mean: f32,
    flux_var: f32,
    since_onset: u32,
    crest_power: f32,
    crest_peak: f32,
}

impl Default for Analyzer {
    fn default() -> Self {
        Self {
            rate: 48_000.0,
            hop: 2400,
            ring: Vec::new(),
            ring_at: 0,
            since: 0,
            hann: Vec::new(),
            frame: Vec::new(),
            windowed: Vec::new(),
            spectrum: Vec::new(),
            power: Vec::new(),
            previous: Vec::new(),
            fft: None,
            yin_fft: None,
            yin_ifft: None,
            scratch: Vec::new(),
            yin_a: Vec::new(),
            yin_sa: Vec::new(),
            yin_r: Vec::new(),
            yin_prefix: Vec::new(),
            yin_d: Vec::new(),
            hop_sum: 0.0,
            hop_peak: 0.0,
            level_power: 0.0,
            peak: 0.0,
            floor_db: -120.0,
            floor_primed: false,
            loud_db: -120.0,
            playing: 0.0,
            centroid: 0.0,
            rolloff: 0.0,
            flatness: 0.0,
            mud: 0.0,
            harsh: 0.0,
            log_pitch: 0.0,
            voiced: 0.0,
            onsets: 0.0,
            flux_mean: 0.0,
            flux_var: 0.0,
            since_onset: 0,
            crest_power: 0.0,
            crest_peak: 0.0,
        }
    }
}

fn to_db(power: f32) -> f32 {
    10.0 * power.max(1e-12).log10()
}

impl Analyzer {
    fn band(&self, lo: f32, hi: f32) -> f32 {
        let per_bin = self.rate / WINDOW as f32;
        let from = (lo / per_bin).ceil() as usize;
        let to = ((hi / per_bin).floor() as usize).min(self.power.len() - 1);
        self.power[from.min(to)..=to].iter().sum()
    }

    /// YIN's pitch over the window (Hz), or None when it isn't clearly pitched. The difference function is librosa's
    /// (1.0): over the whole window, from one autocorrelation, d(k) = 2 (r(0) − r(k)) − Σ_{m<k} x_m².
    fn pitch(&mut self) -> Option<f32> {
        let (Some(fft), Some(ifft)) = (self.yin_fft.clone(), self.yin_ifft.clone()) else { return None };
        // r(k) = Σ_m x_m x_{m+k}: the power spectrum of the zero-padded window, back.
        self.yin_a[..WINDOW].copy_from_slice(&self.frame);
        self.yin_a[WINDOW..].fill(0.0);
        fft.process_with_scratch(&mut self.yin_a, &mut self.yin_sa, &mut self.scratch).ok()?;
        for c in self.yin_sa.iter_mut() {
            *c = Complex32::new(c.norm_sqr(), 0.0);
        }
        ifft.process_with_scratch(&mut self.yin_sa, &mut self.yin_r, &mut self.scratch).ok()?;
        let scale = 1.0 / YIN_FFT as f32;
        self.yin_prefix[0] = 0.0;
        for (i, x) in self.frame.iter().enumerate() {
            self.yin_prefix[i + 1] = self.yin_prefix[i] + (*x as f64) * (*x as f64);
        }
        let r0 = (self.yin_r[0] * scale) as f64;
        let min_lag = ((self.rate / 1000.0).floor() as usize).max(1);
        let max_lag = ((self.rate / 60.0).ceil() as usize).min(YIN_HALF - 1);
        // The cumulative mean normalised difference.
        let mut running = 0.0f64;
        self.yin_d[0] = 1.0;
        for lag in 1..=max_lag {
            let d = 2.0 * (r0 - (self.yin_r[lag] * scale) as f64) - self.yin_prefix[lag];
            running += d;
            self.yin_d[lag] = if running.abs() > 1e-30 { (d * lag as f64 / running) as f32 } else { 1.0 };
        }
        let mut best = None;
        let mut lag = min_lag;
        while lag <= max_lag {
            if self.yin_d[lag] < YIN_THRESHOLD {
                while lag < max_lag && self.yin_d[lag + 1] < self.yin_d[lag] {
                    lag += 1;
                }
                best = Some(lag);
                break;
            }
            lag += 1;
        }
        let lag = match best {
            Some(lag) => lag,
            None => {
                let (lag, value) = (min_lag..=max_lag).map(|l| (l, self.yin_d[l])).fold((0, f32::MAX), |a, b| if b.1 < a.1 { b } else { a });
                if value > VOICED_BELOW {
                    return None;
                }
                lag
            }
        };
        // Parabolic interpolation around the dip.
        let (a, b, c) = (self.yin_d[lag - 1], self.yin_d[lag], self.yin_d[(lag + 1).min(max_lag)]);
        let shift = if (a - 2.0 * b + c).abs() > 1e-9 { 0.5 * (a - c) / (a - 2.0 * b + c) } else { 0.0 };
        Some(self.rate / (lag as f32 + shift.clamp(-1.0, 1.0)))
    }

    /// The measures of the window in `frame` (time order), and its spectrum into `power`.
    fn measure(&mut self) -> Option<Measures> {
        let fft = self.fft.clone()?;
        for i in 0..WINDOW {
            self.windowed[i] = self.frame[i] * self.hann[i];
        }
        fft.process_with_scratch(&mut self.windowed, &mut self.spectrum, &mut self.scratch).ok()?;
        let per_bin = self.rate / WINDOW as f32;
        let (mut total, mut weighted, mut log_sum, mut flux) = (0.0f32, 0.0f32, 0.0f32, 0.0f32);
        for (k, c) in self.spectrum.iter().enumerate() {
            // librosa's floor (amin 1e-10), so the flatness matches it on silent bands too.
            let p = c.norm_sqr().max(1e-10);
            self.power[k] = p;
            total += p;
            weighted += p * k as f32 * per_bin;
            let lm = p.ln();
            log_sum += lm;
            flux += (lm - self.previous[k]).max(0.0);
            self.previous[k] = lm;
        }
        let bins = self.power.len() as f32;
        let mut cumulative = 0.0;
        let mut rolloff = 0.0;
        for (k, p) in self.power.iter().enumerate() {
            cumulative += p;
            if cumulative >= 0.85 * total {
                rolloff = k as f32 * per_bin;
                break;
            }
        }
        Some(Measures {
            centroid: weighted / total,
            rolloff,
            flatness: (log_sum / bins).exp() / (total / bins),
            mud: to_db(self.band(200.0, 500.0)) - to_db(self.band(1000.0, 4000.0)),
            harsh: to_db(self.band(2000.0, 5000.0)) - to_db(self.band(500.0, 2000.0)),
            flux,
            pitch: self.pitch(),
        })
    }

    /// One window's measures, for tests against librosa (`frame`: WINDOW samples, time order). Not for the audio thread.
    pub fn measure_frame(&mut self, frame: &[f32]) -> Option<Measures> {
        self.frame.copy_from_slice(&frame[..WINDOW]);
        self.measure()
    }

    fn analyse(&mut self, params: &Params) {
        // The window in time order.
        let (tail, head) = self.ring.split_at(self.ring_at);
        self.frame[..head.len()].copy_from_slice(head);
        self.frame[head.len()..].copy_from_slice(tail);

        // Levels over the hop.
        let hop_power = (self.hop_sum / self.hop as f64) as f32;
        let level_a = (self.hop as f32 / self.rate / 0.4).min(1.0);
        self.level_power += (hop_power - self.level_power) * level_a;
        let decay = 10f32.powf(-HOP_SECONDS * 20.0 / 20.0); // 20 dB/s peak fall-back
        self.peak = self.hop_peak.max(self.peak * decay);
        let crest_a = (HOP_SECONDS / 1.0).min(1.0);
        self.crest_power += (hop_power - self.crest_power) * crest_a;
        self.crest_peak = self.hop_peak.max(self.crest_peak * 10f32.powf(-HOP_SECONDS * 6.0 / 20.0));
        let hop_db = to_db(hop_power);
        // The floor: what the channel rests on between phrases. It follows quieter hops down fast and louder ones up
        // very slowly (minimum statistics), starting from its first hop.
        if !self.floor_primed {
            self.floor_db = hop_db;
            self.floor_primed = true;
        } else if hop_db < self.floor_db {
            self.floor_db += (hop_db - self.floor_db) * 0.3;
        } else {
            self.floor_db += (hop_db - self.floor_db) * 0.002;
        }
        let over_floor = hop_db > self.floor_db + 10.0 && hop_db > -80.0;
        let playing_a = HOP_SECONDS / 4.0;
        self.playing += ((over_floor as u8 as f32) - self.playing) * playing_a;
        // The tonal measures count the hops near the channel's own loud level (within 20 dB of where it has been loud
        // lately: 3 dB/s down), so a pause, a breath or the bleed between phrases doesn't colour them, and a steady
        // sound counts all the time.
        self.loud_db = if hop_db > self.loud_db { hop_db } else { (self.loud_db - 3.0 * HOP_SECONDS).max(hop_db) };
        let active = hop_db > self.loud_db - 20.0 && hop_db > -80.0;

        let Some(m) = self.measure() else { return };
        let average_a = (HOP_SECONDS / params.get(AVERAGE).max(HOP_SECONDS)).min(1.0);
        // Onsets: spectral flux over its own running mean and spread, at most one each 100 ms.
        let threshold = self.flux_mean + 2.0 * self.flux_var.sqrt();
        self.since_onset = self.since_onset.saturating_add(1);
        let flux = m.flux;
        let onset = active && flux > threshold && self.since_onset >= 2 && self.flux_mean > 0.0;
        if onset {
            self.since_onset = 0;
        }
        let diff = flux - self.flux_mean;
        self.flux_mean += diff * 0.1;
        self.flux_var += (diff * diff - self.flux_var) * 0.1;
        self.onsets += ((onset as u8 as f32) / HOP_SECONDS - self.onsets) * average_a;

        let pitch = m.pitch;
        if active {
            let Measures { centroid, rolloff, flatness, mud, harsh, .. } = m;
            self.centroid += (centroid - self.centroid) * average_a;
            self.rolloff += (rolloff - self.rolloff) * average_a;
            self.flatness += (flatness - self.flatness) * average_a;
            self.mud += (mud - self.mud) * average_a;
            self.harsh += (harsh - self.harsh) * average_a;
            self.voiced += ((pitch.is_some() as u8 as f32) - self.voiced) * average_a;
            if let Some(hz) = pitch {
                let l = hz.ln();
                self.log_pitch = if self.log_pitch == 0.0 { l } else { self.log_pitch + (l - self.log_pitch) * average_a * 2.0 };
            }
        }

        params.report(LEVEL, to_db(self.level_power).max(-120.0));
        params.report(PEAK, (20.0 * self.peak.max(1e-6).log10()).max(-120.0));
        params.report(FLOOR, self.floor_db.max(-120.0));
        params.report(PLAYING, self.playing * 100.0);
        params.report(CENTROID, self.centroid);
        params.report(ROLLOFF, self.rolloff);
        params.report(FLATNESS, self.flatness.clamp(0.0, 1.0));
        params.report(MUD, self.mud.clamp(-40.0, 40.0));
        params.report(HARSH, self.harsh.clamp(-40.0, 40.0));
        params.report(PITCH, if self.voiced > 0.2 && self.log_pitch != 0.0 { self.log_pitch.exp() } else { 0.0 });
        params.report(VOICED, self.voiced * 100.0);
        params.report(ONSETS, self.onsets.clamp(0.0, 20.0));
        params.report(CREST, (20.0 * self.crest_peak.max(1e-6).log10() - to_db(self.crest_power)).clamp(0.0, 40.0));
    }
}

impl Plugin for Analyzer {
    fn info(&self) -> &'static PluginInfo {
        &INFO
    }

    fn prepare(&mut self, sample_rate: f32, _max_block: usize, _channels: usize) {
        self.rate = sample_rate;
        self.hop = ((sample_rate * HOP_SECONDS) as usize).max(1);
        let mut planner = RealFftPlanner::<f32>::new();
        let fft = planner.plan_fft_forward(WINDOW);
        let yin_fft = planner.plan_fft_forward(YIN_FFT);
        let yin_ifft = planner.plan_fft_inverse(YIN_FFT);
        let scratch = fft.get_scratch_len().max(yin_fft.get_scratch_len()).max(yin_ifft.get_scratch_len());
        self.scratch = vec![Complex32::default(); scratch];
        self.spectrum = fft.make_output_vec();
        self.power = vec![0.0; self.spectrum.len()];
        self.previous = vec![0.0; self.spectrum.len()];
        self.yin_a = yin_fft.make_input_vec();
        self.yin_sa = yin_fft.make_output_vec();
        self.yin_r = yin_ifft.make_output_vec();
        self.fft = Some(fft);
        self.yin_fft = Some(yin_fft);
        self.yin_ifft = Some(yin_ifft);
        self.yin_prefix = vec![0.0; WINDOW + 1];
        self.yin_d = vec![1.0; YIN_HALF];
        self.ring = vec![0.0; WINDOW];
        self.frame = vec![0.0; WINDOW];
        self.windowed = vec![0.0; WINDOW];
        // Periodic Hann, as librosa's STFT.
        self.hann = (0..WINDOW).map(|i| 0.5 - 0.5 * (2.0 * std::f32::consts::PI * i as f32 / WINDOW as f32).cos()).collect();
        self.reset();
    }

    /// Nothing: the audio passes through untouched.
    fn latency(&self) -> u32 {
        0
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        if self.ring.is_empty() {
            return;
        }
        let channels = audio.channels().max(1);
        let scale = 1.0 / channels as f32;
        for i in 0..audio.frames() {
            let mut x = 0.0;
            for c in 0..audio.channels() {
                x += audio.channel(c)[i];
            }
            let x = x * scale;
            self.ring[self.ring_at] = x;
            self.ring_at = (self.ring_at + 1) % WINDOW;
            self.hop_sum += (x as f64) * (x as f64);
            self.hop_peak = self.hop_peak.max(x.abs());
            self.since += 1;
            if self.since >= self.hop {
                self.analyse(params);
                self.since = 0;
                self.hop_sum = 0.0;
                self.hop_peak = 0.0;
            }
        }
    }

    fn reset(&mut self) {
        let keep = (self.rate, self.hop);
        self.ring.fill(0.0);
        self.previous.fill(0.0);
        self.ring_at = 0;
        self.since = 0;
        (self.rate, self.hop) = keep;
        self.hop_sum = 0.0;
        self.hop_peak = 0.0;
        self.level_power = 0.0;
        self.peak = 0.0;
        self.floor_db = -120.0;
        self.floor_primed = false;
        self.loud_db = -120.0;
        self.playing = 0.0;
        self.centroid = 0.0;
        self.rolloff = 0.0;
        self.flatness = 0.0;
        self.mud = 0.0;
        self.harsh = 0.0;
        self.log_pitch = 0.0;
        self.voiced = 0.0;
        self.onsets = 0.0;
        self.flux_mean = 0.0;
        self.flux_var = 0.0;
        self.since_onset = 0;
        self.crest_power = 0.0;
        self.crest_peak = 0.0;
    }
}
