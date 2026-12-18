//! `run`: hosts one plugin for the engine. Three threads:
//! - the main thread owns the plugin (`Backend`) and runs every request from the engine;
//! - a reader turns the engine's request lines on stdin into jobs for the main thread;
//! - the audio thread waits for the doorbell and processes each block in the shared memory.
//!
//! The protocol is in `plugin_protocol::protocol`; the engine spawns this as
//! `church-hub-plugin-host run --shm <file> --doorbell <name>`.

use crate::backend::{AudioProcess, Backend, Notice};
use crate::editor::EditorWindow;
use crate::mainloop::{self, MainHandle};
use crate::rt::{self, Counter};
use plugin_protocol::doorbell::{Bell, Listener};
use plugin_protocol::protocol::{Command, Event, Format, Loaded, ParamDesc, ParamSet, Probe, Request, State};
use plugin_protocol::shm::Shm;
use base64::Engine as _;
use serde::Serialize;
use serde_json::Value;
use std::cell::RefCell;
use std::io::{BufRead, Write};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

/// Most channels a slot hands over (the audio thread keeps its channel lists on the stack).
const MAX_CHANNELS: usize = 16;
/// How long after the last change the state is reported, so a knob turn saves once.
const STATE_SETTLE: Duration = Duration::from_secs(1);
const TICK: Duration = Duration::from_millis(100);
/// A second of audio on the test run before going live, after a few blocks of warm-up.
const PROBE_SECONDS: f64 = 1.0;
const PROBE_WARMUP_BLOCKS: u32 = 8;

type AudioSlot = Arc<Mutex<Option<Box<dyn AudioProcess>>>>;

/// Blocks of silence the host runs itself while the engine sends none (the mixer is unplugged), so
/// parameter changes still reach the plugin's audio side, and with it its state and presets.
struct Idle {
    /// When the audio thread last processed a block, in ms since the host started.
    last_block: AtomicU64,
    /// Blocks processed so far (the engine's and silent ones).
    blocks: AtomicU64,
    /// Asked for a silent block; the audio thread clears it when done.
    flush: AtomicBool,
    /// Frames per block now.
    max_block: AtomicU32,
    started: Instant,
    /// Rings our own audio thread.
    bell: Option<Bell>,
}

impl Idle {
    fn now(&self) -> u64 {
        self.started.elapsed().as_millis() as u64
    }

    /// Waits until the plugin's audio side has run another block, so the changes queued for it
    /// have reached it: the engine's next block, or a silent one when the engine sends none.
    fn flush(&self) {
        let before = self.blocks.load(Ordering::Acquire);
        let deadline = Instant::now() + Duration::from_millis(250);
        let mut asked = false;
        while self.blocks.load(Ordering::Acquire) == before && Instant::now() < deadline {
            let quiet = self.now().saturating_sub(self.last_block.load(Ordering::Relaxed)) >= IDLE_AFTER_MS;
            if quiet && !asked {
                if let Some(bell) = &self.bell {
                    self.flush.store(true, Ordering::Release);
                    bell.ring();
                }
                asked = true;
            }
            std::thread::sleep(Duration::from_millis(1));
        }
    }
}

/// The engine counts as idle when it sent no block for this long.
const IDLE_AFTER_MS: u64 = 50;

fn lock(audio: &AudioSlot) -> MutexGuard<'_, Option<Box<dyn AudioProcess>>> {
    audio.lock().unwrap_or_else(|p| p.into_inner())
}

/// What goes to the engine: answers and events, one JSON line each. The plugin's own prints go to
/// stderr (see `claim_stdout`).
struct Out(Mutex<Box<dyn Write + Send>>);

impl Out {
    fn line(&self, value: &impl Serialize) {
        let Ok(mut text) = serde_json::to_string(value) else { return };
        text.push('\n');
        let mut out = self.0.lock().unwrap_or_else(|p| p.into_inner());
        let _ = out.write_all(text.as_bytes()).and_then(|_| out.flush());
    }

    fn answer(&self, id: u64, result: Result<Value, String>) {
        self.line(&match result {
            Ok(ok) => serde_json::json!({ "id": id, "ok": ok }),
            Err(error) => serde_json::json!({ "id": id, "error": error }),
        });
    }

    fn event(&self, event: Event) {
        self.line(&event);
    }
}

/// Keeps the real stdout for the protocol and points fd 1 at stderr, so a plugin printing
/// can't break the engine's reading.
fn claim_stdout() -> Box<dyn Write + Send> {
    #[cfg(unix)]
    unsafe {
        use std::os::fd::FromRawFd;
        let protocol = libc::dup(1);
        if protocol >= 0 && libc::dup2(2, 1) >= 0 {
            return Box::new(std::fs::File::from_raw_fd(protocol));
        }
    }
    Box::new(std::io::stdout())
}

/// The plugin and what goes with it, on the main thread.
struct Host {
    out: Arc<Out>,
    shm: Arc<Shm>,
    audio: AudioSlot,
    backend: Option<Box<dyn Backend>>,
    idle: Arc<Idle>,
    sample_rate: f64,
    max_block: u32,
    name: String,
    editor: Option<EditorWindow>,
    /// When the state last changed and hasn't been reported yet.
    changed: Option<Instant>,
}

thread_local! {
    static HOST: RefCell<Option<Host>> = const { RefCell::new(None) };
}

fn with_host<T>(f: impl FnOnce(&mut Host) -> T) -> Option<T> {
    HOST.with(|host| host.borrow_mut().as_mut().map(f))
}

pub fn run(args: &[String]) -> i32 {
    let flag = |name: &str| args.iter().position(|a| a == name).and_then(|i| args.get(i + 1)).cloned();
    let (Some(shm), Some(doorbell)) = (flag("--shm"), flag("--doorbell")) else {
        eprintln!("usage: run --shm <file> --doorbell <name>");
        return 2;
    };
    let shm = match Shm::open(std::path::Path::new(&shm)) {
        Ok(shm) => Arc::new(shm),
        Err(e) => {
            eprintln!("plugin host: can't open the shared audio block: {e}");
            return 1;
        }
    };
    if shm.channels() > MAX_CHANNELS {
        eprintln!("plugin host: {} channels is more than {MAX_CHANNELS}", shm.channels());
        return 1;
    }
    let listener = match Listener::open(&doorbell) {
        Ok(listener) => listener,
        Err(e) => {
            eprintln!("plugin host: can't open the doorbell: {e}");
            return 1;
        }
    };
    let out = Arc::new(Out(Mutex::new(claim_stdout())));
    let audio: AudioSlot = Arc::new(Mutex::new(None));
    let idle = Arc::new(Idle {
        last_block: AtomicU64::new(0),
        blocks: AtomicU64::new(0),
        flush: AtomicBool::new(false),
        max_block: AtomicU32::new(64),
        started: Instant::now(),
        bell: Bell::open(&doorbell).ok(),
    });

    let (audio_thread_slot, audio_thread_shm, audio_thread_idle) = (audio.clone(), shm.clone(), idle.clone());
    std::thread::Builder::new()
        .name("plugin-audio".into())
        .spawn(move || audio_thread(listener, audio_thread_shm, audio_thread_slot, audio_thread_idle))
        .expect("audio thread");

    mainloop::run(move |main| {
        HOST.with(|host| {
            *host.borrow_mut() = Some(Host { out, shm, audio, backend: None, idle, sample_rate: 48_000.0, max_block: 64, name: String::new(), editor: None, changed: None })
        });
        start_reader(main.clone());
        start_ticker(main);
    })
}

/// Requests from the engine, each run on the main thread. The engine closing stdin ends the host.
fn start_reader(main: MainHandle) {
    std::thread::Builder::new()
        .name("plugin-requests".into())
        .spawn(move || {
            for line in std::io::stdin().lock().lines() {
                let Ok(line) = line else { break };
                match serde_json::from_str::<Request>(&line) {
                    Ok(request) => main.post(Box::new(move || handle(request))),
                    Err(e) => eprintln!("plugin host: unreadable request ({e}): {line}"),
                }
            }
            main.post(Box::new(quit));
        })
        .expect("request thread");
}

fn start_ticker(main: MainHandle) {
    std::thread::Builder::new()
        .name("plugin-ticker".into())
        .spawn(move || loop {
            std::thread::sleep(TICK);
            main.post(Box::new(|| {
                with_host(Host::tick);
            }));
        })
        .expect("ticker thread");
}

fn quit() {
    with_host(|host| {
        host.close_editor();
        if let Some(mut backend) = host.backend.take() {
            if let Some(process) = lock(&host.audio).take() {
                backend.deactivate(process);
            }
            // Plugins may crash on unload; the process ends either way.
            drop(backend);
        }
    });
    std::process::exit(0);
}

fn handle(request: Request) {
    if matches!(request.command, Command::Quit) {
        quit();
    }
    let answered = with_host(|host| {
        let result = host.run(request.command);
        host.out.answer(request.id, result);
        host.forward_notices();
    });
    if answered.is_none() {
        eprintln!("plugin host: request before setup");
    }
}

fn json<T: Serialize>(value: T) -> Result<Value, String> {
    serde_json::to_value(value).map_err(|e| e.to_string())
}

impl Host {
    fn backend(&mut self) -> Result<&mut Box<dyn Backend>, String> {
        self.backend.as_mut().ok_or_else(|| "No plugin is loaded".to_string())
    }

    fn run(&mut self, command: Command) -> Result<Value, String> {
        match command {
            Command::Load { format, path, uid, channels, sample_rate, max_block, generation, state } => {
                json(self.load(format, &path, &uid, channels, sample_rate, max_block, generation, state)?)
            }
            Command::Prepare { sample_rate, max_block, generation } => json(self.prepare(sample_rate, max_block, generation)?),
            Command::Params => json(self.backend()?.params()),
            Command::SetParams { values } => json(self.set_params(values)?),
            Command::GetState => {
                self.idle.flush();
                let data = self.backend()?.state()?;
                json(State { data: base64::engine::general_purpose::STANDARD.encode(data) })
            }
            Command::SetState { data } => {
                let bytes = base64::engine::general_purpose::STANDARD.decode(data).map_err(|e| format!("Bad state: {e}"))?;
                let audio = self.audio.clone();
                let _paused = lock(&audio);
                self.backend()?.set_state(&bytes)?;
                self.changed = Some(Instant::now());
                Ok(Value::Null)
            }
            Command::Programs => json(self.backend()?.programs()),
            Command::LoadProgram { index } => {
                let audio = self.audio.clone();
                let _paused = lock(&audio);
                self.backend()?.load_program(index)?;
                self.changed = Some(Instant::now());
                Ok(Value::Null)
            }
            Command::OpenEditor => self.open_editor().map(|_| Value::Null),
            Command::CloseEditor => {
                self.close_editor();
                Ok(Value::Null)
            }
            Command::Quit => Ok(Value::Null),
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn load(&mut self, format: Format, path: &str, uid: &str, channels: u32, sample_rate: f64, max_block: u32, generation: u32, state: Option<String>) -> Result<Loaded, String> {
        if self.backend.is_some() {
            return Err("A plugin is loaded already".into());
        }
        if channels as usize != self.shm.channels() {
            return Err(format!("The engine asked for {channels} channels but shared {}", self.shm.channels()));
        }
        let mut backend = crate::load(format, std::path::Path::new(path), uid, channels as usize)?;
        if let Some(state) = state {
            match base64::engine::general_purpose::STANDARD.decode(state) {
                Ok(bytes) => {
                    if let Err(e) = backend.set_state(&bytes) {
                        eprintln!("plugin host: the saved state didn't load: {e}");
                    }
                }
                Err(e) => eprintln!("plugin host: the saved state is unreadable: {e}"),
            }
        }
        let description = backend.description();
        self.name = description.name.clone();
        self.backend = Some(backend);
        let probe = self.prepare(sample_rate, max_block, generation)?;
        let backend = self.backend()?;
        let latency = backend.latency();
        let has_editor = cfg!(any(target_os = "macos", windows)) && backend.has_editor();
        let param_count = backend.params().len() as u32;
        Ok(Loaded { description, latency, has_editor, param_count, layout: backend.layout(), probe })
    }

    /// (Re)activates at this rate and block size: a test run first, then live from a clean start.
    fn prepare(&mut self, sample_rate: f64, max_block: u32, generation: u32) -> Result<Probe, String> {
        let audio = self.audio.clone();
        let mut live = lock(&audio);
        let backend = self.backend.as_mut().ok_or("No plugin is loaded")?;
        if let Some(process) = live.take() {
            backend.deactivate(process);
        }
        let mut process = backend.activate(sample_rate, max_block)?;
        let probe = probe(process.as_mut(), self.shm.channels(), sample_rate, max_block);
        // Back to a clean start: the test noise mustn't ring on in a reverb's tail.
        backend.deactivate(process);
        let process = backend.activate(sample_rate, max_block)?;
        let latency = backend.latency();
        *live = Some(process);
        self.sample_rate = sample_rate;
        self.max_block = max_block;
        self.idle.max_block.store(max_block, Ordering::Relaxed);
        let header = self.shm.header();
        header.latency.store(latency, Ordering::Relaxed);
        if let Some(count) = rt::allocations(Counter::Audio) {
            header.allocations.store(count, Ordering::Relaxed);
        }
        // Whatever the engine asked before is dropped; it starts over from here.
        header.done.store(header.request.load(Ordering::Acquire), Ordering::Release);
        header.prepared.store(generation, Ordering::Release);
        Ok(probe)
    }

    /// Restarts processing the same way (the plugin asked: its latency or layout changed).
    fn reactivate(&mut self) {
        // What changed must reach the audio side first: it may be what changed the latency.
        self.idle.flush();
        let audio = self.audio.clone();
        let mut live = lock(&audio);
        let Some(backend) = self.backend.as_mut() else { return };
        let Some(process) = live.take() else { return };
        backend.deactivate(process);
        match backend.activate(self.sample_rate, self.max_block) {
            Ok(process) => *live = Some(process),
            Err(e) => eprintln!("plugin host: the plugin wouldn't restart: {e}"),
        }
        self.shm.header().latency.store(backend.latency(), Ordering::Relaxed);
    }

    fn set_params(&mut self, values: Vec<ParamSet>) -> Result<Vec<ParamDesc>, String> {
        let backend = self.backend()?;
        let params = backend.params();
        let mut targets = Vec::with_capacity(values.len());
        for set in &values {
            let param = find_param(&params, &set.param)?;
            if param.read_only {
                return Err(format!("\"{}\" is read-only", param.name));
            }
            let plain = match (&set.text, set.value) {
                (Some(text), _) => text_value(backend.as_mut(), param, text)?,
                (None, Some(value)) => value,
                (None, None) => return Err(format!("Give \"{}\" a value or a text", param.name)),
            };
            targets.push((param.id, plain));
        }
        for &(id, plain) in &targets {
            backend.set_param(id, plain)?;
        }
        self.idle.flush();
        self.changed = Some(Instant::now());
        let backend = self.backend()?;
        Ok(targets.iter().filter_map(|&(id, _)| backend.param(id)).collect())
    }

    fn open_editor(&mut self) -> Result<(), String> {
        if let Some(editor) = &self.editor {
            if editor.is_open() {
                editor.front();
                return Ok(());
            }
        }
        self.close_editor();
        let backend = self.backend.as_mut().ok_or("No plugin is loaded")?;
        if !backend.has_editor() {
            return Err("This plugin has no window of its own".into());
        }
        let (window, parent) = EditorWindow::open(&self.name, 400, 300)?;
        match backend.open_editor(parent) {
            Ok((width, height)) => {
                window.resize(width, height);
                window.show();
                self.editor = Some(window);
                self.out.event(Event::EditorOpened);
                Ok(())
            }
            Err(e) => {
                window.close();
                Err(e)
            }
        }
    }

    fn close_editor(&mut self) {
        if let Some(window) = self.editor.take() {
            if let Some(backend) = self.backend.as_mut() {
                backend.close_editor();
            }
            window.close();
            self.out.event(Event::EditorClosed);
        }
    }

    fn tick(&mut self) {
        if let Some(backend) = self.backend.as_mut() {
            backend.idle();
        }
        if self.editor.as_ref().is_some_and(|w| !w.is_open()) {
            self.close_editor();
        }
        self.forward_notices();
        if self.changed.is_some_and(|t| t.elapsed() >= STATE_SETTLE) {
            self.changed = None;
            self.idle.flush();
            if let Some(Ok(data)) = self.backend.as_mut().map(|b| b.state()) {
                self.out.event(Event::State { data: base64::engine::general_purpose::STANDARD.encode(data) });
            }
        }
    }

    /// What the plugin did on its own side, as events for the engine.
    fn forward_notices(&mut self) {
        let Some(backend) = self.backend.as_mut() else { return };
        let notices = backend.take_notices();
        for notice in notices {
            match notice {
                Notice::ParamChanged { id } => {
                    self.changed = Some(Instant::now());
                    if let Some(param) = self.backend.as_mut().and_then(|b| b.param(id)) {
                        self.out.event(Event::ParamChanged { id, value: param.value, text: param.text });
                    }
                }
                Notice::ParamsChanged => {
                    self.changed = Some(Instant::now());
                    self.out.event(Event::ParamsChanged);
                }
                Notice::LatencyChanged | Notice::RestartRequested => {
                    self.reactivate();
                    let samples = self.shm.header().latency.load(Ordering::Relaxed);
                    self.out.event(Event::Latency { samples });
                }
                Notice::CallbackRequested => {
                    if let Some(backend) = self.backend.as_mut() {
                        backend.idle();
                    }
                }
                Notice::ResizeEditor { width, height } => {
                    if let Some(window) = &self.editor {
                        window.resize(width, height);
                    }
                }
                Notice::Dirty => self.changed = Some(Instant::now()),
            }
        }
    }
}

/// The parameter `key` names: its id, its name, or a name that differs only in case and spacing.
pub fn find_param<'a>(params: &'a [ParamDesc], key: &str) -> Result<&'a ParamDesc, String> {
    let key = key.trim();
    if let Ok(id) = key.parse::<u32>() {
        if let Some(param) = params.iter().find(|p| p.id == id) {
            return Ok(param);
        }
    }
    let fold = |s: &str| s.chars().filter(|c| c.is_alphanumeric()).flat_map(char::to_lowercase).collect::<String>();
    let wanted = fold(key);
    if let Some(param) = params.iter().find(|p| p.name.eq_ignore_ascii_case(key)).or_else(|| params.iter().find(|p| fold(&p.name) == wanted)) {
        return Ok(param);
    }
    let close: Vec<&str> = params.iter().filter(|p| !wanted.is_empty() && fold(&p.name).contains(&wanted)).map(|p| p.name.as_str()).take(8).collect();
    Err(if close.is_empty() {
        format!("No parameter \"{key}\" (host_fx_params lists them)")
    } else {
        format!("No parameter \"{key}\"; did you mean: {}?", close.join(", "))
    })
}

/// The plain value of `text` for `param`: as the plugin reads it, else a choice by name, else a
/// number at its start ("-12 dB").
fn text_value(backend: &mut dyn Backend, param: &ParamDesc, text: &str) -> Result<f64, String> {
    if let Some(index) = param.choices.iter().position(|c| c.trim().eq_ignore_ascii_case(text.trim())) {
        let steps = param.steps.max(1) as f64;
        return Ok(param.min + (param.max - param.min) * index as f64 / steps);
    }
    if let Some(value) = backend.text_to_value(param.id, text) {
        return Ok(value);
    }
    let number: String = text.trim().chars().take_while(|c| c.is_ascii_digit() || matches!(c, '-' | '+' | '.')).collect();
    number.parse::<f64>().map_err(|_| {
        if param.choices.is_empty() {
            format!("\"{}\" can't read \"{text}\"; give a number from {} to {} {}", param.name, param.min, param.max, param.unit)
        } else {
            format!("\"{}\" is one of: {}", param.name, param.choices.join(", "))
        }
    })
}

/// Runs a second of noise through the plugin on this thread, timing each block and counting the
/// allocations it makes (after a few blocks of warm-up).
fn probe(process: &mut dyn AudioProcess, channels: usize, sample_rate: f64, max_block: u32) -> Probe {
    let frames = max_block as usize;
    let mut noise = vec![vec![0.0f32; frames]; channels];
    let mut out = vec![vec![0.0f32; frames]; channels];
    let mut seed = 0x1234_5678u32;
    let blocks = ((sample_rate * PROBE_SECONDS) / frames as f64).ceil() as u32 + PROBE_WARMUP_BLOCKS;
    let budget = frames as f64 / sample_rate;
    let (mut total, mut peak) = (0.0f64, 0.0f64);
    let counting = rt::count_this_thread(Counter::Probe);
    let mut start_count = None;
    for block in 0..blocks {
        for channel in noise.iter_mut() {
            for sample in channel.iter_mut() {
                seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                *sample = ((seed >> 9) as f32 / (1 << 23) as f32 - 0.5) * 0.5;
            }
        }
        if block == PROBE_WARMUP_BLOCKS {
            start_count = rt::allocations(Counter::Probe);
        }
        // On the stack: the probe itself mustn't allocate while it counts.
        let empty: &[f32] = &[];
        let mut ins: [&[f32]; MAX_CHANNELS] = [empty; MAX_CHANNELS];
        let mut outs: [&mut [f32]; MAX_CHANNELS] = Default::default();
        for (c, (input, output)) in noise.iter().zip(out.iter_mut()).enumerate() {
            ins[c] = input;
            outs[c] = output;
        }
        let started = Instant::now();
        process.process(&ins[..channels], &mut outs[..channels], frames);
        let seconds = started.elapsed().as_secs_f64();
        if block >= PROBE_WARMUP_BLOCKS {
            total += seconds;
            peak = peak.max(seconds);
        }
    }
    let measured = (blocks - PROBE_WARMUP_BLOCKS).max(1) as f64;
    let end_count = rt::allocations(Counter::Probe);
    rt::stop_counting(Counter::Probe);
    Probe {
        blocks: blocks - PROBE_WARMUP_BLOCKS,
        average_percent: (total / measured / budget * 100.0) as f32,
        peak_percent: (peak / budget * 100.0) as f32,
        allocations: if counting { start_count.zip(end_count).map(|(a, b)| b - a) } else { None },
    }
}

/// Waits for the doorbell and processes every block the engine hands over.
fn audio_thread(listener: Listener, shm: Arc<Shm>, audio: AudioSlot, idle: Arc<Idle>) {
    rt::make_realtime();
    rt::count_this_thread(Counter::Audio);
    let header = shm.header();
    let channels = shm.channels();
    while listener.wait() {
        loop {
            let request = header.request.load(Ordering::Acquire);
            if request == header.done.load(Ordering::Acquire) {
                break;
            }
            let mut live = lock(&audio);
            // Not processing (loading, restarting): `prepare` catches up with the engine after.
            let Some(process) = live.as_mut() else { break };
            let frames = (header.frames.load(Ordering::Relaxed) as usize).min(plugin_protocol::protocol::SHM_CAPACITY as usize);
            let empty: &[f32] = &[];
            let mut ins: [&[f32]; MAX_CHANNELS] = [empty; MAX_CHANNELS];
            let mut outs: [&mut [f32]; MAX_CHANNELS] = Default::default();
            for c in 0..channels {
                // Safe: the engine waits for `done` before touching these again.
                unsafe {
                    ins[c] = &shm.input(c)[..frames];
                    outs[c] = &mut shm.output(c)[..frames];
                }
            }
            let started = Instant::now();
            process.process(&ins[..channels], &mut outs[..channels], frames);
            let nanos = started.elapsed().as_nanos().min(u32::MAX as u128) as u32;
            drop(live);
            header.process_ns.store(nanos, Ordering::Relaxed);
            if let Some(count) = rt::allocations(Counter::Audio) {
                header.allocations.store(count, Ordering::Relaxed);
            }
            header.done.store(request, Ordering::Release);
            idle.last_block.store(idle.now(), Ordering::Relaxed);
            idle.blocks.fetch_add(1, Ordering::Release);
        }
        if idle.flush.swap(false, Ordering::AcqRel) && header.request.load(Ordering::Acquire) == header.done.load(Ordering::Acquire) {
            run_silence(&audio, channels, idle.max_block.load(Ordering::Relaxed) as usize);
            idle.blocks.fetch_add(1, Ordering::Release);
        }
    }
    // The engine is gone.
    std::process::exit(0);
}

/// One block of silence through the plugin (see `Idle`). Its output goes nowhere.
fn run_silence(audio: &AudioSlot, channels: usize, max_block: usize) {
    const FRAMES: usize = 64;
    let frames = FRAMES.min(max_block.max(1));
    let silence = [[0.0f32; FRAMES]; MAX_CHANNELS];
    let mut scratch = [[0.0f32; FRAMES]; MAX_CHANNELS];
    let mut live = lock(audio);
    let Some(process) = live.as_mut() else { return };
    let empty: &[f32] = &[];
    let mut ins: [&[f32]; MAX_CHANNELS] = [empty; MAX_CHANNELS];
    let mut outs: [&mut [f32]; MAX_CHANNELS] = Default::default();
    for (c, (input, output)) in silence.iter().zip(scratch.iter_mut()).enumerate().take(channels) {
        ins[c] = &input[..frames];
        outs[c] = &mut output[..frames];
    }
    process.process(&ins[..channels], &mut outs[..channels], frames);
}
