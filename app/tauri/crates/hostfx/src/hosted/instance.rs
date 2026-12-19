//! One installed plugin running for a slot, in its own plugin host process: starting it, talking
//! to it, and noticing when it dies or hangs. The audio thread reaches it only through `Shared` (the
//! shared audio block, the doorbell and atomics), via `Proxy`.
//!
//! A request waits for the host (up to `REQUEST_TIMEOUT`), so callers that mustn't wait (the audio
//! daemon's request loop) hand it to the instance's own request thread (`run_off`); the watchdog
//! (`tick`) never waits: it sends the heartbeat, kills a host that stopped answering it or stopped
//! finishing blocks (restarted like a crash), and asks for a changed state in the background.

use super::doorbell::Bell;
use super::job_object;
use super::lines::{self, Line};
use super::protocol::{Command, Event, Format, Loaded, ParamDesc, ParamSet, Request, State, NOT_COUNTED};
use super::proxy::Proxy;
use super::shm::Shm;
use super::host_command;
use crate::processor::SlotKind;
use serde::de::DeserializeOwned;
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::io::{BufReader, Write};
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
/// How often a running host is asked for a sign of life (`Command::Ping`, answered by its main thread).
const HEARTBEAT_EVERY: Duration = Duration::from_secs(2);
/// A host whose main thread doesn't answer within this hangs (a plug-in stuck in a call): it is killed and
/// restarted like a crash.
const HEARTBEAT_TIMEOUT: Duration = Duration::from_secs(10);
/// While the plug-in's own window is open, a dialog of its (a licence, a file picker) may hold the main thread.
const HEARTBEAT_TIMEOUT_EDITOR: Duration = Duration::from_secs(60);
/// A host whose audio thread finishes no block for this long while blocks wait hangs too.
const AUDIO_STALL: Duration = Duration::from_secs(10);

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
    /// The plugin's output went NaN or infinite (`Proxy::reset`, on the audio thread): the watchdog restarts
    /// its host like a crash, as the plugin's own state is what keeps producing it.
    pub faulted: AtomicBool,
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
type Job = Box<dyn FnOnce() + Send>;

struct Control {
    process: Option<Process>,
    pending: HashMap<u64, Reply>,
    status: Status,
    /// The rate and block size the host should run at.
    sample_rate: f64,
    max_block: u32,
    /// The latest state the host reported or was given (base64), restored after a crash.
    state: Option<String>,
    /// The plug-in changed since its state was last taken: ask it again (while its slot plays).
    state_changed: bool,
    /// A `GetState` for `refresh_state` is on its way.
    fetching_state: bool,
    /// A state the engine's copy of the slot doesn't have yet, and whether the server hears of it
    /// (`fx.pluginState`; not for a state it asked for itself).
    fresh_state: Option<(String, bool)>,
    /// The heartbeat on its way: when it went, and where its answer comes.
    heartbeat: Option<(Instant, mpsc::Receiver<Result<Value, String>>)>,
    last_heartbeat: Instant,
    /// The host's last finished block (`done`) and when it was last seen to move.
    audio_progress: (u32, Instant),
    /// Why the watchdog killed the host, for its crash message.
    killed: Option<String>,
    /// The kind of status last given out by `take_status_change`.
    reported: Option<std::mem::Discriminant<Status>>,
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
    /// The instance's own request thread (`run_off`), started on first use.
    worker: Mutex<Option<mpsc::Sender<Job>>>,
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
            faulted: AtomicBool::new(false),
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
                fetching_state: false,
                fresh_state: None,
                heartbeat: None,
                last_heartbeat: Instant::now(),
                audio_progress: (0, Instant::now()),
                killed: None,
                reported: None,
                crashes: Vec::new(),
                crashed_at: None,
                launch: 0,
            }),
            next_id: AtomicU64::new(1),
            editor_open: AtomicBool::new(false),
            worker: Mutex::new(None),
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

    /// The status, when it became another kind (starting, running, crashed, failed) since the last call.
    pub fn take_status_change(&self) -> Option<Status> {
        let mut control = self.lock();
        let kind = std::mem::discriminant(&control.status);
        (control.reported != Some(kind)).then(|| {
            control.reported = Some(kind);
            control.status.clone()
        })
    }

    pub fn loaded(&self) -> Option<Loaded> {
        match &self.lock().status {
            Status::Running { loaded } => Some((**loaded).clone()),
            _ => None,
        }
    }

    /// The host process's id while it runs.
    pub fn host_pid(&self) -> Option<u32> {
        self.lock().process.as_ref().map(|p| p.child.id())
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

    /// Runs `job` on this plug-in's own request thread, after the ones before it: whatever it asks the host
    /// waits there, never on the caller's thread.
    pub fn run_off(&self, job: impl FnOnce() + Send + 'static) {
        let mut worker = self.worker.lock().unwrap_or_else(|p| p.into_inner());
        let job: Job = Box::new(job);
        // A thread that ended (a job panicked) gets a successor.
        let job = match worker.as_ref() {
            Some(jobs) => match jobs.send(job) {
                Ok(()) => return,
                Err(mpsc::SendError(job)) => job,
            },
            None => job,
        };
        let (jobs, inbox) = mpsc::channel::<Job>();
        std::thread::Builder::new()
            .name("plugin-host-requests".into())
            .spawn(move || inbox.into_iter().for_each(|job| job()))
            .expect("plug-in request thread");
        jobs.send(job).expect("the request thread was just started");
        *worker = Some(jobs);
    }

    /// Asks the host for its state in the background when it changed, one ask at a time; `take_fresh_state`
    /// has it once it came. A failed ask is logged and forgotten: the next change asks again.
    pub fn refresh_state(&self) {
        let Some(this) = self.this.upgrade() else { return };
        {
            let mut control = self.lock();
            if !control.state_changed || control.fetching_state {
                return;
            }
            control.state_changed = false;
            control.fetching_state = true;
        }
        self.run_off(move || {
            let fetched = this.request::<State>(Command::GetState);
            let mut control = this.lock();
            control.fetching_state = false;
            match fetched {
                Ok(state) => {
                    control.state = Some(state.data.clone());
                    control.fresh_state = Some((state.data, true));
                }
                Err(e) => eprintln!("hostfx: {} didn't give its state: {e}", this.effect_id),
            }
        });
    }

    /// A state the engine's copy of the slot doesn't have yet, and whether to tell the server
    /// (`fx.pluginState`).
    pub fn take_fresh_state(&self) -> Option<(String, bool)> {
        self.lock().fresh_state.take()
    }

    /// The state to save now, asking the host for it (falls back to the last one known). Waits for the host.
    pub fn current_state(&self) -> Option<String> {
        match self.request::<State>(Command::GetState) {
            Ok(state) => {
                let mut control = self.lock();
                control.state = Some(state.data.clone());
                control.state_changed = false;
                let announce = control.fresh_state.take().is_some_and(|(_, announce)| announce);
                control.fresh_state = Some((state.data.clone(), announce));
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

    /// The watchdog's round, never waiting for the host: kills a hung one (`watch`), and restarts a crashed
    /// host after a moment, unless it crashed too often.
    pub fn tick(&self) {
        self.watch();
        let due = {
            let control = self.lock();
            matches!(control.status, Status::Crashed { restarting: true, .. }) && control.crashed_at.is_some_and(|t| t.elapsed() >= RESTART_DELAY)
        };
        if due {
            self.lock().crashed_at = None;
            self.launch_in_background();
        }
    }

    /// Kills a host that hangs (its main thread stopped answering the heartbeat, or its audio thread stopped
    /// finishing blocks) or whose plugin's output went NaN or infinite. Its reader then sees it gone (`on_exit`) and it restarts like a crash.
    fn watch(&self) {
        let mut control = self.lock();
        let now = Instant::now();
        if !matches!(control.status, Status::Running { .. }) || control.process.is_none() {
            control.heartbeat = None;
            return;
        }
        let limit = if self.editor_open.load(Ordering::Relaxed) { HEARTBEAT_TIMEOUT_EDITOR } else { HEARTBEAT_TIMEOUT };
        let mut hung = None;
        match control.heartbeat.take() {
            Some((sent, answer)) => match answer.try_recv() {
                Err(mpsc::TryRecvError::Empty) if now - sent > limit => hung = Some(format!("The plug-in stopped responding (no answer for {} s)", limit.as_secs())),
                Err(mpsc::TryRecvError::Empty) => control.heartbeat = Some((sent, answer)),
                // Answered, or the host is gone (`on_exit` has it).
                _ => {}
            },
            None if now - control.last_heartbeat >= HEARTBEAT_EVERY => {
                let (reply, answer) = mpsc::channel();
                if self.send(&mut control, Command::Ping, Some(reply)).is_ok() {
                    control.heartbeat = Some((now, answer));
                }
                control.last_heartbeat = now;
            }
            None => {}
        }
        let header = self.shared.shm.header();
        let done = header.done.load(Ordering::Acquire);
        let waiting = self.shared.ready() && header.request.load(Ordering::Acquire) != done;
        if done != control.audio_progress.0 || !waiting {
            control.audio_progress = (done, now);
        } else if now - control.audio_progress.1 > AUDIO_STALL {
            hung = hung.or(Some(format!("The plug-in's audio stopped (no block finished for {} s)", AUDIO_STALL.as_secs())));
        }
        if self.shared.faulted.swap(false, Ordering::AcqRel) {
            hung = hung.or(Some("The plug-in's output went NaN or infinite".to_string()));
        }
        if let Some(why) = hung {
            eprintln!("hostfx: {}: {why}; killing its host", self.effect_id);
            control.killed = Some(why);
            if let Some(process) = control.process.as_mut() {
                let _ = process.child.kill();
            }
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
        job_object::kill_with_engine(&child);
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
        eprintln!(
            "hostfx: loaded {} ({}, {}) for a slot in host {}: {}, {} parameters, CPU {:.1}% peak {:.1}% on a test run",
            loaded.description.name,
            loaded.description.vendor,
            self.format.as_str(),
            self.host_pid().unwrap_or(0),
            loaded.layout,
            loaded.param_count,
            loaded.probe.average_percent,
            loaded.probe.peak_percent
        );
        let header = self.shared.shm.header();
        header.latency.store(loaded.latency, Ordering::Relaxed);
        let mut control = self.lock();
        if (control.sample_rate, control.max_block) != (sample_rate, max_block) {
            // The engine moved to another rate or block size while it loaded: prepare it again (the slot plays dry or
            // silent until it has).
            let generation = self.shared.generation.fetch_add(1, Ordering::AcqRel) + 1;
            let prepare = Command::Prepare { sample_rate: control.sample_rate, max_block: control.max_block, generation };
            self.send(&mut control, prepare, None)?;
        }
        self.shared.alive.store(true, Ordering::Release);
        control.audio_progress = (header.done.load(Ordering::Acquire), Instant::now());
        control.last_heartbeat = Instant::now();
        control.status = Status::Running { loaded: Box::new(loaded) };
        Ok(())
    }

    /// Writes `command` to the host; its answer goes to `reply`. Returns the request's id.
    fn send(&self, control: &mut Control, command: Command, reply: Option<Reply>) -> Result<u64, String> {
        let id = self.next_id.fetch_add(1, Ordering::Relaxed);
        let process = control.process.as_mut().ok_or("The plugin isn't running")?;
        let mut line = serde_json::to_string(&Request { id, command }).map_err(|e| e.to_string())?;
        line.push('\n');
        process.stdin.write_all(line.as_bytes()).and_then(|_| process.stdin.flush()).map_err(|_| "The plugin host stopped".to_string())?;
        if let Some(reply) = reply {
            control.pending.insert(id, reply);
        }
        Ok(id)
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
        let id = {
            let mut control = self.lock();
            self.send(&mut control, command, Some(reply))?
        };
        let value = match answer.recv_timeout(timeout) {
            Ok(result) => result?,
            Err(mpsc::RecvTimeoutError::Timeout) => {
                self.lock().pending.remove(&id);
                return Err(format!("The plugin didn't answer within {} s", timeout.as_secs()));
            }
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
        control.heartbeat = None;
        let Some(mut process) = control.process.take() else { return };
        let exit = wait_briefly(&mut process.child);
        let exit = control.killed.take().unwrap_or(exit);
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

/// The host's answers and events, one line each (at most `lines::MAX_LINE`: a longer one is skipped, and its
/// request times out), until its stdout closes.
fn read_messages(instance: Weak<Instance>, stdout: std::process::ChildStdout, launch: u64) {
    lines::read_lines(BufReader::new(stdout), lines::MAX_LINE, |line| {
        let Some(instance) = instance.upgrade() else { return false };
        let line = match line {
            Line::Text(line) => line,
            Line::TooLong => {
                eprintln!("plugin {}: a line longer than {} MiB from its host, skipped", instance.effect_id, lines::MAX_LINE >> 20);
                return true;
            }
            Line::NotUtf8 => {
                eprintln!("plugin {}: a line from its host that isn't UTF-8, skipped", instance.effect_id);
                return true;
            }
        };
        let Ok(message) = serde_json::from_str::<Value>(&line) else {
            eprintln!("plugin {}: {line}", instance.effect_id);
            return true;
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
        true
    });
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
