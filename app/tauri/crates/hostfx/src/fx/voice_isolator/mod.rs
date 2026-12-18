//! Voice isolation, the second option for a speech mic beside `speech-denoise`: Inworld's Voice
//! Isolator (voice-isolator-v1-realtime, Apache-2.0), a 58M-parameter band-split network of attention
//! and Mamba blocks over a 48 kHz STFT (2048-point window, 10 ms hop). It keeps the foreground voice and
//! takes out what isn't it (noise, room, music under the words) and keeps the voice's timbre; much
//! heavier than DeepFilterNet (about 2.2 billion multiply-adds a hop), so it runs on the GPU through
//! ONNX Runtime (`model`): DirectML on Windows, CoreML on macOS, falling back to the CPU.
//!
//! Each 10 ms hop: the newest 2048 samples' windowed spectrum goes through the network with its stream
//! state (`model::Model`); the decoder's output for that frame bounds a complex mask and a residual that
//! are applied to the spectrum two frames back (its 20 ms look-ahead), and the change is overlap-added
//! onto the dry signal: output = input + Isolation × change. Its delay is fixed: the window and the
//! look-ahead, 3008 samples (62.7 ms), plus the offload's one hop.
//!
//! It always runs offloaded (`fx::offload`, built on its worker; the runtime allocates per run). The
//! model loads on a thread of its own (downloading its weights the first time): until it's ready, and
//! whenever it can't keep up live, the voice passes through dry with the same delay, so turning it on,
//! a slow first load or a CPU that's too slow never shifts or gaps the mix.

pub mod model;

use super::offload::Effect;
use crate::plugin::{AudioBlock, ParamInfo, Params, PluginInfo, Preset};
use model::{Device, BINS, HOP, LOOKAHEAD, N_FFT};
use realfft::num_complex::Complex32;
use realfft::{ComplexToReal, RealFftPlanner, RealToComplex};
use std::sync::mpsc::{self, Receiver, TryRecvError};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

const ISOLATION: usize = 0;
const DEVICE: usize = 1;
const RUNS_ON: usize = 2;
const LOAD: usize = 3;

pub const STARTING: f32 = 0.0;
pub const DOWNLOADING: f32 = 1.0;
pub const GPU_DIRECTML: f32 = 2.0;
pub const GPU_COREML: f32 = 3.0;
pub const CPU: f32 = 4.0;
pub const TOO_SLOW: f32 = 5.0;
pub const UNAVAILABLE: f32 = 6.0;

static RUNS_ON_CHOICES: [&str; 7] = ["Starting", "Downloading model", "GPU (DirectML)", "GPU (CoreML)", "CPU", "Too slow live: bypassed", "Unavailable"];

static PARAMS: [ParamInfo; 4] = [
    ParamInfo::new("isolation", "Isolation", 0.0, 100.0, 100.0, "%").help("How much of what isn't the voice it takes out: 100 % is the model's full isolation, lower lets some of the room and the noise back under the voice, 0 % is the voice untouched."),
    ParamInfo::choice("device", "Run on", 0, &["GPU if available", "CPU"]).help("Where the model runs: the GPU (DirectML on Windows, CoreML on a Mac), falling back to the CPU when there is none, or the CPU always. Changing it reloads the model; the voice passes through dry meanwhile."),
    ParamInfo { id: "runsOn", name: "Runs on", min: 0.0, max: 6.0, default: 0.0, unit: "", choices: &RUNS_ON_CHOICES, meter: true, help: "Where the model runs now, or why it doesn't: downloading its model the first time (233 MB), a device too slow to keep up live, usually a CPU (it then passes the voice through; offline renders still use it), or unavailable (no ONNX Runtime beside the app, or a sample rate other than 48 kHz)." },
    ParamInfo::meter("load", "Load", 0.0, 100.0, "%").help("Time the model takes per 10 ms hop, as a share of the 10 ms (under 100 % keeps up live); the download's progress while the model downloads."),
];

static PRESETS: [Preset; 3] = [
    Preset { name: "Natural", description: "Noise and room down, a little of the room left around the voice", values: &[("isolation", 75.0)] },
    Preset { name: "Clean", description: "A clean sermon or reading voice", values: &[("isolation", 90.0)] },
    Preset { name: "Isolated", description: "The voice alone: noise, room and music under it removed", values: &[("isolation", 100.0)] },
];

pub static INFO: PluginInfo = PluginInfo {
    id: "voice-isolator",
    name: "Voice isolator",
    category: "utility",
    description: "Inworld Voice Isolator on the GPU: keeps the speaking voice and removes everything else (noise, rustle, room echo, music under the words) in real time, keeping the voice's own timbre.",
    tags: &["speech", "preacher", "sermon", "readings", "voice isolation", "noise", "denoise", "reverb removal", "broadcast", "livestream", "gpu"],
    notes: "The second option for a speech mic, beside Speech denoise: stronger (it also takes out room echo and music under the voice) and heavier, so it runs on the GPU. Put it first on the preacher's mic (after a high-pass, before the dynamics). Isolation 100 % is the model's full effect; 75-90 % lets a little room back for a natural sound. It adds 73 ms (the 2048-sample window, its 20 ms look-ahead and one 10 ms hand-over), compensated by the mix. Runs on shows where it runs: a DirectX 12 GPU on Windows or Apple's GPU and Neural Engine on a Mac take a few ms a hop; a CPU usually can't keep up live, and then the voice passes through untouched (offline renders still process it). The first time, it downloads its model (233 MB, from Hugging Face) and passes the voice through meanwhile. Speech mics only; one voice per insert (on a stereo insert it listens to both sides summed and takes the same out of each). 48 kHz only.",
    source: "Inworld Voice Isolator, voice-isolator-v1-realtime (Inworld AI; Apache-2.0), weights unchanged (downloaded from Hugging Face, checked by SHA-256), its streaming step exported to ONNX by scripts/voice-isolator/export_onnx.py and run by ONNX Runtime (Microsoft; MIT) with DirectML or CoreML; the wrapper is ours.",
    params: &PARAMS,
    presets: &PRESETS,
};

/// What the loader thread hands over: the model and what a hop costs on it.
type Loaded = Result<(model::Model, Duration), String>;

/// Models of isolators that went away (a chain rebuilt, the engine restarted), by the `device` choice they
/// were loaded for: the next isolator takes one at once rather than loading the model again.
static IDLE: Mutex<Vec<(usize, model::Model, Duration)>> = Mutex::new(Vec::new());
const IDLE_MAX: usize = 2;

/// Above this share of a hop, a device can't keep up live (the worker needs some slack).
const LIVE_BUDGET: f64 = 0.85;

pub struct VoiceIsolator {
    sample_rate: f32,
    channels: usize,
    model: Option<model::Model>,
    loading: Option<Receiver<Loaded>>,
    /// The `device` choice the model was loaded for.
    loaded_for: Option<usize>,
    status: f32,
    too_slow_live: bool,
    offline: bool,
    was_running: bool,
    /// A running average of the step's time, seconds, and what a hop took when the model loaded.
    step_seconds: f64,
    hop_time: Duration,
    /// The input summed to mono, newest at the end: the analysis frame is its last N_FFT.
    history: Vec<f32>,
    /// Each channel's input, laid out as `history`: the dry output is its first HOP.
    dry: Vec<Vec<f32>>,
    /// Each channel's samples of the hop being collected, and of the last hop's output being played out.
    pending: Vec<Vec<f32>>,
    out: Vec<Vec<f32>>,
    /// The voice's change for the hop played out, the same on every channel.
    change_out: Vec<f32>,
    filled: usize,
    fft: Arc<dyn RealToComplex<f32>>,
    ifft: Arc<dyn ComplexToReal<f32>>,
    window: Vec<f32>,
    frame: Vec<f32>,
    spectrum: Vec<Complex32>,
    interleaved: Vec<f32>,
    /// The last LOOKAHEAD + 1 frames' spectra, by frame number modulo.
    spectra: Vec<Vec<Complex32>>,
    change: Vec<Complex32>,
    synthesis: Vec<f32>,
    scratch_fwd: Vec<Complex32>,
    scratch_inv: Vec<Complex32>,
    /// Overlap-add of the change and of the window's square, aligned with `history`'s first N_FFT.
    ola: Vec<f32>,
    envelope: Vec<f32>,
    /// Frames run since the model (re)started, and synthesized.
    run: usize,
    synthesized: usize,
    /// The isolation amount applied, smoothed (it ramps in and out when the model starts or stops).
    amount: f32,
    ramp: f32,
}

impl Default for VoiceIsolator {
    fn default() -> Self {
        let mut planner = RealFftPlanner::<f32>::new();
        let fft = planner.plan_fft_forward(N_FFT);
        let ifft = planner.plan_fft_inverse(N_FFT);
        let (scratch_fwd, scratch_inv) = (fft.make_scratch_vec(), ifft.make_scratch_vec());
        // torch.hann_window: periodic.
        let window = (0..N_FFT).map(|n| 0.5 - 0.5 * (2.0 * std::f32::consts::PI * n as f32 / N_FFT as f32).cos()).collect();
        Self {
            sample_rate: 48_000.0,
            channels: 1,
            model: None,
            loading: None,
            loaded_for: None,
            status: STARTING,
            too_slow_live: false,
            offline: false,
            was_running: false,
            step_seconds: 0.0,
            hop_time: Duration::ZERO,
            history: vec![0.0; N_FFT + LOOKAHEAD * HOP],
            dry: vec![vec![0.0; N_FFT + LOOKAHEAD * HOP]],
            pending: vec![vec![0.0; HOP]],
            out: vec![vec![0.0; HOP]],
            change_out: vec![0.0; HOP],
            filled: 0,
            fft,
            ifft,
            window,
            frame: vec![0.0; N_FFT],
            spectrum: vec![Complex32::default(); BINS],
            interleaved: vec![0.0; BINS * 2],
            spectra: vec![vec![Complex32::default(); BINS]; LOOKAHEAD + 1],
            change: vec![Complex32::default(); BINS],
            synthesis: vec![0.0; N_FFT],
            scratch_fwd,
            scratch_inv,
            ola: vec![0.0; N_FFT],
            envelope: vec![0.0; N_FFT],
            run: 0,
            synthesized: 0,
            amount: 0.0,
            ramp: 0.0,
        }
    }
}

impl VoiceIsolator {
    /// The delay it reports and has: the analysis window and the look-ahead (the hop it collects
    /// before running is inside the window).
    pub const LATENCY: usize = N_FFT + LOOKAHEAD * HOP;

    fn start_loading(&mut self, device: usize) {
        self.set_aside();
        self.loaded_for = Some(device);
        self.too_slow_live = false;
        self.status = STARTING;
        let (tx, rx) = mpsc::channel();
        self.loading = Some(rx);
        let idle = {
            let mut idle = IDLE.lock().unwrap_or_else(|e| e.into_inner());
            idle.iter().position(|(for_device, _, _)| *for_device == device).map(|at| idle.remove(at))
        };
        if let Some((_, model, hop)) = idle {
            let _ = tx.send(Ok((model, hop)));
            return;
        }
        let spawned = std::thread::Builder::new().name("voice-isolator load".into()).spawn(move || {
            let loaded = model::load(device == 0).and_then(|mut m| {
                let hop = model::time_hop(&mut m, 12)?;
                Ok((m, hop))
            });
            let _ = tx.send(loaded);
        });
        if spawned.is_err() {
            self.loading = None;
            self.status = UNAVAILABLE;
        }
    }

    /// Leaves the model for the next isolator (`IDLE`).
    fn set_aside(&mut self) {
        if let (Some(mut model), Some(device)) = (self.model.take(), self.loaded_for) {
            model.reset();
            let mut idle = IDLE.lock().unwrap_or_else(|e| e.into_inner());
            idle.push((device, model, self.hop_time));
            if idle.len() > IDLE_MAX {
                idle.remove(0);
            }
        }
    }

    /// Takes the model when the loader has it; reports the download meanwhile.
    fn poll_loading(&mut self, params: &Params) {
        let Some(rx) = &self.loading else { return };
        match rx.try_recv() {
            Ok(Ok((model, hop))) => {
                self.status = match model.device {
                    Device::DirectMl => GPU_DIRECTML,
                    Device::CoreMl => GPU_COREML,
                    Device::Cpu => CPU,
                };
                self.step_seconds = hop.as_secs_f64();
                self.hop_time = hop;
                self.too_slow_live = hop.as_secs_f64() > LIVE_BUDGET * HOP as f64 / self.sample_rate as f64;
                self.model = Some(model);
                self.loading = None;
                self.restart();
            }
            Ok(Err(error)) => {
                eprintln!("voice-isolator: {error}");
                self.status = UNAVAILABLE;
                self.loading = None;
            }
            Err(TryRecvError::Empty) => {
                let permille = model::DOWNLOAD_PERMILLE.load(std::sync::atomic::Ordering::Relaxed);
                if model::is_downloading() {
                    self.status = DOWNLOADING;
                    params.report(LOAD, permille as f32 / 10.0);
                }
            }
            Err(TryRecvError::Disconnected) => {
                self.status = UNAVAILABLE;
                self.loading = None;
            }
        }
    }

    /// The model's stream starts over (its state and the overlap-add); the dry path goes on.
    fn restart(&mut self) {
        if let Some(model) = self.model.as_mut() {
            model.reset();
        }
        self.ola.fill(0.0);
        self.envelope.fill(0.0);
        self.run = 0;
        self.synthesized = 0;
    }

    fn running(&self) -> bool {
        self.model.is_some() && (self.offline || !self.too_slow_live)
    }

    /// One hop: `history` has just taken the hop's samples; fills `out`.
    fn hop(&mut self, params: &Params) {
        let running = self.running();
        if running && !self.was_running {
            self.restart();
        }
        self.was_running = running;
        if running {
            if let Err(error) = self.analyse_and_step(params) {
                eprintln!("voice-isolator: {error}; passing the voice through");
                self.model = None;
                self.status = UNAVAILABLE;
            }
        }
        // The change for the oldest HOP samples of `history` is final once a frame has covered them
        // fully (5 frames overlap every sample): before that, the dry signal alone.
        let target = if self.running() && self.synthesized >= N_FFT.div_ceil(HOP) {
            params.get(ISOLATION) / 100.0
        } else {
            0.0
        };
        for i in 0..HOP {
            self.amount += (target - self.amount) * self.ramp;
            let change = if self.envelope[i] > 1e-6 { self.ola[i] / self.envelope[i] } else { 0.0 };
            self.change_out[i] = self.amount * change;
        }
        for (out, dry) in self.out.iter_mut().zip(&self.dry) {
            for i in 0..HOP {
                out[i] = dry[i] + self.change_out[i];
            }
        }
        self.ola.copy_within(HOP.., 0);
        self.envelope.copy_within(HOP.., 0);
        let tail = N_FFT - HOP;
        self.ola[tail..].fill(0.0);
        self.envelope[tail..].fill(0.0);
    }

    fn analyse_and_step(&mut self, params: &Params) -> Result<(), String> {
        let start = self.history.len() - N_FFT;
        for (i, x) in self.frame.iter_mut().enumerate() {
            *x = self.history[start + i] * self.window[i];
        }
        self.fft.process_with_scratch(&mut self.frame, &mut self.spectrum, &mut self.scratch_fwd).map_err(|e| e.to_string())?;
        for (k, c) in self.spectrum.iter().enumerate() {
            self.interleaved[2 * k] = c.re;
            self.interleaved[2 * k + 1] = c.im;
        }
        let slot = self.run % (LOOKAHEAD + 1);
        self.spectra[slot].copy_from_slice(&self.spectrum);
        let model = self.model.as_mut().expect("running");
        let started = Instant::now();
        model.step(&self.interleaved)?;
        let seconds = started.elapsed().as_secs_f64();
        self.step_seconds += (seconds - self.step_seconds) * 0.05;
        params.report(LOAD, (100.0 * self.step_seconds * self.sample_rate as f64 / HOP as f64) as f32);
        // Live, a device that falls behind for good passes the voice through rather than glitch.
        if !self.offline && self.step_seconds > HOP as f64 / self.sample_rate as f64 {
            self.too_slow_live = true;
        }
        self.run += 1;
        if self.run <= LOOKAHEAD {
            return Ok(());
        }
        // The frame LOOKAHEAD back, corrected by this hop's output: its window is history[0..N_FFT].
        let back = &self.spectra[(self.run - 1 - LOOKAHEAD) % (LOOKAHEAD + 1)];
        let raw = &model.raw;
        const BOUND: f32 = 0.5;
        for k in 0..BINS {
            let r = &raw[4 * k..4 * k + 4];
            let mask = Complex32::new(2.0 * r[0].tanh(), 2.0 * r[1].tanh());
            let (a, b) = (r[2].tanh(), r[3].tanh());
            let norm = (a * a + b * b).sqrt().max(1.0);
            let scale = BOUND * back[k].norm() / norm;
            self.change[k] = back[k] * mask + Complex32::new(a * scale, b * scale);
        }
        // A real signal's DC and Nyquist bins are real.
        self.change[0].im = 0.0;
        self.change[BINS - 1].im = 0.0;
        self.ifft.process_with_scratch(&mut self.change, &mut self.synthesis, &mut self.scratch_inv).map_err(|e| e.to_string())?;
        let norm = 1.0 / N_FFT as f32;
        for i in 0..N_FFT {
            let w = self.window[i];
            self.ola[i] += self.synthesis[i] * norm * w;
            self.envelope[i] += w * w;
        }
        self.synthesized += 1;
        Ok(())
    }
}

impl Effect for VoiceIsolator {
    fn prepare(&mut self, sample_rate: f32, _max_block: usize, channels: usize) {
        self.sample_rate = sample_rate;
        self.channels = channels.max(1);
        self.dry = vec![vec![0.0; self.history.len()]; self.channels];
        self.pending = vec![vec![0.0; HOP]; self.channels];
        self.out = vec![vec![0.0; HOP]; self.channels];
        self.ramp = 1.0 - (-1.0 / (0.03 * sample_rate)).exp();
        self.reset();
        if sample_rate as u32 != 48_000 {
            self.model = None;
            self.loading = None;
            self.status = UNAVAILABLE;
            return;
        }
        // The model loads with the first block, which brings the device chosen.
    }

    fn latency(&self) -> u32 {
        Self::LATENCY as u32
    }

    fn set_offline(&mut self, offline: bool) {
        self.offline = offline;
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        if self.sample_rate as u32 == 48_000 {
            let device = params.choice(DEVICE);
            if self.loaded_for != Some(device) {
                self.start_loading(device);
            }
            self.poll_loading(params);
        }
        let status = if self.model.is_some() && self.too_slow_live && !self.offline { TOO_SLOW } else { self.status };
        params.report(RUNS_ON, status);
        let (frames, channels) = (audio.frames(), audio.channels().min(self.channels));
        if channels == 0 {
            return;
        }
        let gain = 1.0 / channels as f32;
        for i in 0..frames {
            for c in 0..channels {
                let x = audio.channel(c)[i];
                audio.channel_mut(c)[i] = self.out[c][self.filled];
                self.pending[c][self.filled] = x;
            }
            self.filled += 1;
            if self.filled == HOP {
                self.filled = 0;
                let at = self.history.len() - HOP;
                self.history.copy_within(HOP.., 0);
                self.history[at..].fill(0.0);
                for c in 0..channels {
                    self.dry[c].copy_within(HOP.., 0);
                    self.dry[c][at..].copy_from_slice(&self.pending[c]);
                    for (h, x) in self.history[at..].iter_mut().zip(&self.pending[c]) {
                        *h += x * gain;
                    }
                }
                self.hop(params);
            }
        }
    }

    fn reset(&mut self) {
        self.filled = 0;
        self.history.fill(0.0);
        self.dry.iter_mut().chain(&mut self.pending).chain(&mut self.out).for_each(|b| b.fill(0.0));
        self.change_out.fill(0.0);
        self.amount = 0.0;
        self.restart();
    }
}

impl Drop for VoiceIsolator {
    fn drop(&mut self) {
        self.set_aside();
    }
}
