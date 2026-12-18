//! One installed plugin running for a slot, in its own plugin host process: starting it, talking
//! to it, and noticing when it dies. The audio thread reaches it only through `Shared` (the shared
//! audio block, the doorbell and atomics), via `Proxy`.

use super::doorbell::Bell;
use super::protocol::{Command, Event, Format, Loaded, ParamDesc, ParamSet, Request, State, NOT_COUNTED};
use super::proxy::Proxy;
use super::shm::Shm;
use super::host_command;
use crate::processor::SlotKind;
use serde::de::DeserializeOwned;
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::process::{Child, ChildStdin, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex, MutexGuard, Weak};
use std::time::{Duration, Instant};

/// Loading a big plugin (sample libraries, convolution) can take a while.
const LOAD_TIMEOUT: Duration = Duration::from_secs(45);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);
/// Crashes within this window count towards giving up on restarting.
const CRASH_WINDOW: Duration = Duration::from_secs(600);
const MAX_RESTARTS: usize = 3;
const RESTART_DELAY: Duration = Duration::from_secs(1);

/// What the audio thread shares with the control side about a hosted plugin: atomics only.
pub struct Shared {
    pub shm: Shm,
    pub bell: Bell,
    /// The host process is up and its plugin loaded.
    pub alive: AtomicBool,
    /// The `Load`/`Prepare` generation the engine wants; the host's `prepared` must equal it.
    pub generation: AtomicU32,
    /// Blocks the plugin didn't finish in time (played dry or silent instead).
    pub late_blocks: AtomicU64,
    pub blocks: AtomicU64,
    /// The plugin's own time in percent of each block (f32 bits): smoothed, and the worst since read.
    pub cpu: AtomicU32,
    pub cpu_peak: AtomicU32,
}

impl Shared {
    /// Ready to take a block at the engine's current rate and block size.
    #[inline]
    pub fn ready(&self) -> bool {
        self.alive.load(Ordering::Acquire) && self.shm.header().prepared.load(Ordering::Acquire) == self.generation.load(Ordering::Acquire)
    }

    pub fn record_cpu(&self, percent: f32) {
        let average = f32::from_bits(self.cpu.load(Ordering::Relaxed));
        self.cpu.store((average + 0.02 * (percent - average)).to_bits(), Ordering::Relaxed);
        if percent > f32::from_bits(self.cpu_peak.load(Ordering::Relaxed)) {
            self.cpu_peak.store(percent.to_bits(), Ordering::Relaxed);
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase", tag = "state")]
pub enum Status {
    Starting,
    Running { loaded: Box<Loaded> },
    /// The process died; it is restarted unless it crashed too often.
    Crashed { message: String, crashes: usize, restarting: bool },
    /// The plugin wouldn't load (missing, refused the setup): not retried.
    Failed { message: String },
}

/// A hosted plugin's live numbers, for the slot's status.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HostedStatus {
    #[serde(flatten)]
    pub status: Status,
    pub format: Format,
    pub name: String,
    pub vendor: String,
    pub editor_open: bool,
    /// The plugin's own CPU, percent of each block: smoothed and the worst since the last status.
    pub plugin_cpu: f32,
    pub plugin_cpu_peak: f32,
    /// Blocks it didn't finish in time, of all blocks since it started.
    pub late_blocks: u64,
    pub blocks: u64,
    /// Allocations and frees on its audio thread since it started (None: not counted here).
    pub allocations: Option<u64>,
    pub latency: u32,
}

struct Process {
    child: Child,
    stdin: ChildStdin,
}

type Reply = mpsc::Sender<Result<Value, String>>;

struct Control {
    process: Option<Process>,
    pending: HashMap<u64, Reply>,
    status: Status,
    /// The rate and block size the host should run at.
    sample_rate: f64,
    max_block: u32,
    /// The latest state the host reported or was given (base64), restored after a crash.
    state: Option<String>,
    /// A state newer than the slot's saved one.
    state_changed: bool,
    crashes: Vec<Instant>,
    crashed_at: Option<Instant>,
    /// Which start of the host this is: a reader thread only reports its own process's exit.
    launch: u64,
}

pub struct Instance {
    pub effect_id: String,
    format: Format,
    uid: String,
    path: String,
    shared: Arc<Shared>,
    control: Mutex<Control>,
    next_id: AtomicU64,
    editor_open: AtomicBool,
    // So a reader thread can reach its instance without keeping it alive.
    this: Weak<Instance>,
}

impl Instance {
    /// Starts the plugin host for `effect_id` (from `path`) in the background: the slot plays dry or
    /// silent until it is loaded. `state` is what `state()` gave before (base64).
    pub fn start(effect_id: &str, path: &str, channels: usize, sample_rate: f64, max_block: u32, state: Option<String>) -> Result<Arc<Self>, String> {
        let (format, uid) = Format::parse_effect_id(effect_id).ok_or_else(|| format!("\"{effect_id}\" isn't an installed plugin's id"))?;
        let shm = Shm::create(channels.max(1)).map_err(|e| format!("Couldn't set up the shared audio block: {e}"))?;
        let bell = Bell::create().map_err(|e| format!("Couldn't set up the audio doorbell: {e}"))?;
        let shared = Arc::new(Shared {
            shm,
            bell,
            alive: AtomicBool::new(false),
            generation: AtomicU32::new(0),
            late_blocks: AtomicU64::new(0),
            blocks: AtomicU64::new(0),
            cpu: AtomicU32::new(0),
            cpu_peak: AtomicU32::new(0),
        });
        let instance = Arc::new_cyclic(|this| Self {
            effect_id: effect_id.to_owned(),
            format,
            uid: uid.to_owned(),
            path: path.to_owned(),
            shared,
            control: Mutex::new(Control {
                process: None,
                pending: HashMap::new(),
                status: Status::Starting,
                sample_rate,
                max_block,
                state,
                state_changed: false,
                crashes: Vec::new(),
                crashed_at: None,
                launch: 0,
            }),
            next_id: AtomicU64::new(1),
            editor_open: AtomicBool::new(false),
            this: this.clone(),
        });
        instance.launch_in_background();
        Ok(instance)
    }

    fn lock(&self) -> MutexGuard<'_, Control> {
        self.control.lock().unwrap_or_else(|p| p.into_inner())
    }

    pub fn shared(&self) -> &Arc<Shared> {
        &self.shared
    }

    /// The audio thread's side, for a slot of `kind`.
    pub fn proxy(self: &Arc<Self>, kind: SlotKind) -> Proxy {
        Proxy::new(self.clone(), kind)
    }

    pub fn status(&self) -> Status {
        self.lock().status.clone()
    }

    pub fn loaded(&self) -> Option<Loaded> {
        match &self.lock().status {
            Status::Running { loaded } => Some((**loaded).clone()),
            _ => None,
        }
    }

    pub fn latency(&self) -> u32 {
        self.shared.shm.header().latency.load(Ordering::Relaxed)
    }

    pub fn live_status(&self) -> HostedStatus {
        let status = self.status();
        let (name, vendor) = match &status {
            Status::Running { loaded } => (loaded.description.name.clone(), loaded.description.vendor.clone()),
            _ => (String::new(), String::new()),
        };
        let allocations = self.shared.shm.header().allocations.load(Ordering::Relaxed);
        HostedStatus {
            status,
            format: self.format,
            name,
            vendor,
            editor_open: self.editor_open.load(Ordering::Relaxed),
            plugin_cpu: f32::from_bits(self.shared.cpu.load(Ordering::Relaxed)),
            plugin_cpu_peak: f32::from_bits(self.shared.cpu_peak.swap(0, Ordering::Relaxed)),
            late_blocks: self.shared.late_blocks.load(Ordering::Relaxed),
            blocks: self.shared.blocks.load(Ordering::Relaxed),
            allocations: (allocations != NOT_COUNTED).then_some(allocations),
            latency: self.latency(),
        }
    }

    /// The engine runs at this rate and block size now: the host re-prepares if it differs.
    /// Doesn't wait: the slot plays dry or silent until the host has.
    pub fn prepare(&self, sample_rate: f64, max_block: u32) {
        let mut control = self.lock();
        if control.sample_rate == sample_rate && control.max_block == max_block {
            return;
        }
        control.sample_rate = sample_rate;
        control.max_block = max_block;
        if matches!(control.status, Status::Running { .. }) {
            let generation = self.shared.generation.fetch_add(1, Ordering::AcqRel) + 1;
            let _ = self.send(&mut control, Command::Prepare { sample_rate, max_block, generation }, None);
        }
    }

    /// The plug-in's state changed (it said so, or was set) since the state was last taken.
    pub fn state_changed(&self) -> bool {
        self.lock().state_changed
    }

    /// The newest state, if it changed since the last call (to save with the slot).
    pub fn take_changed_state(&self) -> Option<String> {
        let mut control = self.lock();
        if !control.state_changed {
            return None;
        }
        control.state_changed = false;
        control.state.clone()
    }

    /// The state to save now, asking the host for it (falls back to the last one known).
    pub fn current_state(&self) -> Option<String> {
        match self.request::<State>(Command::GetState) {
            Ok(state) => {
                let mut control = self.lock();
                control.state = Some(state.data.clone());
                control.state_changed = false;
                Some(state.data)
            }
            Err(_) => self.lock().state.clone(),
        }
    }

    pub fn params(&self) -> Result<Vec<ParamDesc>, String> {
        self.request(Command::Params)
    }

    pub fn set_params(&self, values: Vec<ParamSet>) -> Result<Vec<ParamDesc>, String> {
        let set = self.request(Command::SetParams { values })?;
        self.lock().state_changed = true;
        Ok(set)
    }

    pub fn programs(&self) -> Result<Vec<String>, String> {
        self.request(Command::Programs)
    }

    pub fn load_program(&self, index: u32) -> Result<(), String> {
        self.request::<Value>(Command::LoadProgram { index })?;
        self.lock().state_changed = true;
        Ok(())
    }

    /// Restores a state (a preset file's bytes, base64).
    pub fn set_state(&self, data: String) -> Result<(), String> {
        self.request::<Value>(Command::SetState { data: data.clone() })?;
        let mut control = self.lock();
        control.state = Some(data);
        control.state_changed = true;
        Ok(())
    }

    pub fn open_editor(&self) -> Result<(), String> {
        self.request::<Value>(Command::OpenEditor)?;
        self.editor_open.store(true, Ordering::Relaxed);
        Ok(())
    }

    pub fn close_editor(&self) -> Result<(), String> {
        self.request::<Value>(Command::CloseEditor)?;
        self.editor_open.store(false, Ordering::Relaxed);
        Ok(())
    }

    /// The watchdog's round: restarts a crashed host after a moment, unless it crashed too often.
    pub fn tick(&self) {
        let due = {
            let control = self.lock();
            matches!(control.status, Status::Crashed { restarting: true, .. }) && control.crashed_at.is_some_and(|t| t.elapsed() >= RESTART_DELAY)
        };
        if due {
            self.lock().crashed_at = None;
            self.launch_in_background();
        }
    }

    /// Starts it again after it crashed too often or failed (the user asked).
    pub fn restart(&self) {
        {
            let mut control = self.lock();
            if matches!(control.status, Status::Starting) {
                return;
            }
            control.crashes.clear();
            if let Some(mut process) = control.process.take() {
                let _ = process.child.kill();
            }
            self.shared.alive.store(false, Ordering::Release);
            control.status = Status::Starting;
        }
        self.launch_in_background();
    }

    fn launch_in_background(&self) {
        let Some(this) = self.this.upgrade() else { return };
        self.lock().status = Status::Starting;
        std::thread::Builder::new()
            .name("plugin-host-launch".into())
            .spawn(move || {
                if let Err(message) = this.launch() {
                    eprintln!("hostfx: {} didn't load: {message}", this.effect_id);
                    let mut control = this.lock();
                    if !matches!(control.status, Status::Crashed { .. }) {
                        control.status = Status::Failed { message };
                        if let Some(mut process) = control.process.take() {
                            let _ = process.child.kill();
                        }
                    }
                }
            })
            .expect("launch thread");
    }

    fn launch(&self) -> Result<(), String> {
        let (program, prefix) = host_command().ok_or("The plugin host isn't available in this build")?;
        let mut command = std::process::Command::new(&program);
        command
            .args(&prefix)
            .arg(super::protocol::RUN)
            .arg("--shm")
            .arg(self.shared.shm.path())
            .arg("--doorbell")
            .arg(self.shared.bell.name())
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::inherit());
        let mut child = command.spawn().map_err(|e| format!("Couldn't start the plugin host ({}): {e}", program.display()))?;
        let stdin = child.stdin.take().expect("piped stdin");
        let stdout = child.stdout.take().expect("piped stdout");
        let (sample_rate, max_block, state, launch) = {
            let mut control = self.lock();
            control.process = Some(Process { child, stdin });
            control.launch += 1;
            (control.sample_rate, control.max_block, control.state.clone(), control.launch)
        };
        let this = self.this.clone();
        std::thread::Builder::new()
            .name("plugin-host-reader".into())
            .spawn(move || read_messages(this, stdout, launch))
            .map_err(|e| e.to_string())?;

        let generation = self.shared.generation.fetch_add(1, Ordering::AcqRel) + 1;
        let load = Command::Load {
            format: self.format,
            path: self.path.clone(),
            uid: self.uid.clone(),
            channels: self.shared.shm.channels() as u32,
            sample_rate,
            max_block,
            generation,
            state,
        };
        let loaded: Loaded = self.request_with(load, LOAD_TIMEOUT)?;
        self.shared.shm.header().latency.store(loaded.latency, Ordering::Relaxed);
        self.shared.alive.store(true, Ordering::Release);
        eprintln!(
            "hostfx: loaded {} ({}, {}) for a slot: {}, {} parameters, CPU {:.1}% peak {:.1}% on a test run",
            loaded.description.name, loaded.description.vendor, self.format.as_str(), loaded.layout, loaded.param_count, loaded.probe.average_percent, loaded.probe.peak_percent
        );
        self.lock().status = Status::Running { loaded: Box::new(loaded) };
        Ok(())
    }

    fn send(&self, control: &mut Control, command: Command, reply: Option<Reply>) -> Result<(), String> {
        let id = self.next_id.fetch_add(1, Ordering::Relaxed);
        let process = control.process.as_mut().ok_or("The plugin isn't running")?;
        let mut line = serde_json::to_string(&Request { id, command }).map_err(|e| e.to_string())?;
        line.push('\n');
        process.stdin.write_all(line.as_bytes()).and_then(|_| process.stdin.flush()).map_err(|_| "The plugin host stopped".to_string())?;
        if let Some(reply) = reply {
            control.pending.insert(id, reply);
        }
        Ok(())
    }

    fn request<T: DeserializeOwned>(&self, command: Command) -> Result<T, String> {
        if !matches!(self.lock().status, Status::Running { .. }) {
            return Err(match self.status() {
                Status::Starting => "The plugin is still loading".into(),
                Status::Crashed { message, .. } => format!("The plugin crashed: {message}"),
                Status::Failed { message } => format!("The plugin didn't load: {message}"),
                Status::Running { .. } => unreachable!(),
            });
        }
        self.request_with(command, REQUEST_TIMEOUT)
    }

    fn request_with<T: DeserializeOwned>(&self, command: Command, timeout: Duration) -> Result<T, String> {
        let (reply, answer) = mpsc::channel();
        {
            let mut control = self.lock();
            self.send(&mut control, command, Some(reply))?;
        }
        let value = match answer.recv_timeout(timeout) {
            Ok(result) => result?,
            Err(mpsc::RecvTimeoutError::Timeout) => return Err(format!("The plugin didn't answer within {} s", timeout.as_secs())),
            Err(mpsc::RecvTimeoutError::Disconnected) => return Err("The plugin host stopped".into()),
        };
        serde_json::from_value(value).map_err(|e| format!("Unexpected answer from the plugin host: {e}"))
    }

    fn on_event(&self, event: Event) {
        match event {
            Event::State { data } => {
                let mut control = self.lock();
                control.state = Some(data);
                control.state_changed = true;
            }
            Event::Latency { samples } => self.shared.shm.header().latency.store(samples, Ordering::Relaxed),
            Event::EditorOpened => self.editor_open.store(true, Ordering::Relaxed),
            Event::EditorClosed => self.editor_open.store(false, Ordering::Relaxed),
            Event::Log { message } => eprintln!("plugin {}: {message}", self.effect_id),
            Event::ParamChanged { .. } | Event::ParamsChanged => self.lock().state_changed = true,
        }
    }

    /// The host's stdout closed: it exited or crashed.
    fn on_exit(&self, launch: u64) {
        let mut control = self.lock();
        if control.launch != launch {
            return;
        }
        self.shared.alive.store(false, Ordering::Release);
        self.editor_open.store(false, Ordering::Relaxed);
        for (_, reply) in control.pending.drain() {
            let _ = reply.send(Err("The plugin host stopped".into()));
        }
        let Some(mut process) = control.process.take() else { return };
        let exit = wait_briefly(&mut process.child);
        if matches!(control.status, Status::Failed { .. }) {
            return;
        }
        control.crashes.retain(|t| t.elapsed() < CRASH_WINDOW);
        control.crashes.push(Instant::now());
        let crashes = control.crashes.len();
        let restarting = crashes <= MAX_RESTARTS;
        let message = format!("{exit}{}", if restarting { "; restarting it" } else { "; crashed too often, not restarted" });
        eprintln!("hostfx: {} {message}", self.effect_id);
        control.status = Status::Crashed { message: exit, crashes, restarting };
        control.crashed_at = Some(Instant::now());
    }
}

impl Drop for Instance {
    fn drop(&mut self) {
        let control = self.control.get_mut().unwrap_or_else(|p| p.into_inner());
        if let Some(mut process) = control.process.take() {
            // Ask it to quit (it saves nothing: the slot has its state), then make sure.
            let _ = process.stdin.write_all(b"{\"id\":0,\"cmd\":\"quit\"}\n");
            drop(process.stdin);
            std::thread::spawn(move || {
                let deadline = Instant::now() + Duration::from_secs(2);
                while Instant::now() < deadline {
                    if let Ok(Some(_)) = process.child.try_wait() {
                        return;
                    }
                    std::thread::sleep(Duration::from_millis(20));
                }
                let _ = process.child.kill();
                let _ = process.child.wait();
            });
        }
    }
}

fn read_messages(instance: Weak<Instance>, stdout: std::process::ChildStdout, launch: u64) {
    let mut lines = BufReader::new(stdout).lines();
    while let Some(Ok(line)) = lines.next() {
        let Some(instance) = instance.upgrade() else { return };
        let Ok(message) = serde_json::from_str::<Value>(&line) else {
            eprintln!("plugin {}: {line}", instance.effect_id);
            continue;
        };
        if let Some(id) = message.get("id").and_then(Value::as_u64) {
            let reply = instance.lock().pending.remove(&id);
            if let Some(reply) = reply {
                let result = match message.get("error").and_then(Value::as_str) {
                    Some(error) => Err(error.to_owned()),
                    None => Ok(message.get("ok").cloned().unwrap_or(Value::Null)),
                };
                let _ = reply.send(result);
            }
        } else if let Ok(event) = serde_json::from_value::<Event>(message) {
            instance.on_event(event);
        }
    }
    if let Some(instance) = instance.upgrade() {
        instance.on_exit(launch);
    }
}

/// How the process ended, in words.
fn wait_briefly(child: &mut Child) -> String {
    let deadline = Instant::now() + Duration::from_millis(500);
    loop {
        match child.try_wait() {
            Ok(Some(status)) => return describe_exit(status),
            Ok(None) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(10)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return "The plugin host stopped answering".into();
            }
        }
    }
}

fn describe_exit(status: std::process::ExitStatus) -> String {
    #[cfg(unix)]
    {
        use std::os::unix::process::ExitStatusExt;
        if let Some(signal) = status.signal() {
            let name = match signal {
                4 => " (illegal instruction)",
                6 => " (abort)",
                10 | 7 => " (bus error)",
                11 => " (segmentation fault)",
                9 => " (killed)",
                _ => "",
            };
            return format!("The plugin crashed: signal {signal}{name}");
        }
    }
    match status.code() {
        Some(0) => "The plugin host quit".into(),
        Some(code) => format!("The plugin host exited with code {code}"),
        None => "The plugin host stopped".into(),
    }
}
