//! What a CLAP plugin can call on us. Its requests can come from any thread, so they only raise
//! flags in an `Inbox` that the backend turns into notices on the main thread. Its timers (and, on
//! Linux, the file descriptors it watches) run from `Backend::idle`.

use clack_extensions::audio_ports::{AudioPortRescanFlags, HostAudioPorts, HostAudioPortsImpl};
use clack_extensions::gui::{GuiSize, HostGui, HostGuiImpl};
use clack_extensions::latency::{HostLatency, HostLatencyImpl};
use clack_extensions::log::{HostLog, HostLogImpl, LogSeverity};
#[cfg(target_os = "linux")]
use clack_extensions::posix_fd::{FdFlags, HostPosixFd, HostPosixFdImpl};
use clack_extensions::params::{HostParams, HostParamsImplMainThread, HostParamsImplShared, ParamClearFlags, ParamRescanFlags};
use clack_extensions::state::{HostState, HostStateImpl};
use clack_extensions::timer::{HostTimer, HostTimerImpl, TimerId};
use clack_host::prelude::*;
use std::cell::RefCell;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

/// The host's callbacks, tied together for clack.
pub struct Host;

impl HostHandlers for Host {
    type Shared<'a> = Shared;
    type MainThread<'a> = MainThread;
    type AudioProcessor<'a> = ();

    fn declare_extensions(builder: &mut HostExtensions<Self>, _shared: &Shared) {
        builder
            .register::<HostLog>()
            .register::<HostParams>()
            .register::<HostLatency>()
            .register::<HostState>()
            .register::<HostGui>()
            .register::<HostAudioPorts>()
            .register::<HostTimer>();
        #[cfg(target_os = "linux")]
        builder.register::<HostPosixFd>();
    }
}

/// What the plugin asked for since the backend last looked.
#[derive(Default)]
pub struct Inbox {
    pub restart: AtomicBool,
    /// on_main_thread is due (`idle` clears it).
    pub callback: AtomicBool,
    /// The same request, for `take_notices`.
    pub callback_notice: AtomicBool,
    /// The plugin has parameter changes to report while not processing.
    pub flush: AtomicBool,
    pub latency: AtomicBool,
    pub params: AtomicBool,
    pub dirty: AtomicBool,
    /// The editor size it asked for (`GuiSize::pack_to_u64`), 0 for none.
    pub resize: AtomicU64,
}

impl Inbox {
    pub fn take(flag: &AtomicBool) -> bool {
        flag.swap(false, Ordering::AcqRel)
    }

    fn raise(flag: &AtomicBool) {
        flag.store(true, Ordering::Release);
    }
}

/// Thread-safe callbacks.
pub struct Shared {
    pub inbox: Arc<Inbox>,
}

impl SharedHandler<'_> for Shared {
    fn request_restart(&self) {
        Inbox::raise(&self.inbox.restart);
    }

    /// It processes whenever it's active.
    fn request_process(&self) {}

    fn request_callback(&self) {
        Inbox::raise(&self.inbox.callback);
        Inbox::raise(&self.inbox.callback_notice);
    }
}

impl HostLogImpl for Shared {
    fn log(&self, severity: LogSeverity, message: &str) {
        eprintln!("plugin [{severity:?}]: {message}");
    }
}

impl HostParamsImplShared for Shared {
    fn request_flush(&self) {
        Inbox::raise(&self.inbox.flush);
    }
}

impl HostGuiImpl for Shared {
    fn resize_hints_changed(&self) {}

    fn request_resize(&self, size: GuiSize) -> Result<(), HostError> {
        self.inbox.resize.store(size.pack_to_u64(), Ordering::Release);
        Ok(())
    }

    fn request_show(&self) -> Result<(), HostError> {
        Ok(())
    }

    fn request_hide(&self) -> Result<(), HostError> {
        Ok(())
    }

    fn closed(&self, _was_destroyed: bool) {}
}

/// Main-thread callbacks.
pub struct MainThread {
    inbox: Arc<Inbox>,
    pub timers: RefCell<Timers>,
    #[cfg(target_os = "linux")]
    pub fds: RefCell<super::fds::Fds>,
}

impl MainThread {
    pub fn new(inbox: Arc<Inbox>) -> Self {
        Self {
            inbox,
            timers: RefCell::default(),
            #[cfg(target_os = "linux")]
            fds: RefCell::default(),
        }
    }
}

impl MainThreadHandler<'_> for MainThread {}

impl HostParamsImplMainThread for MainThread {
    fn rescan(&self, _flags: ParamRescanFlags) {
        Inbox::raise(&self.inbox.params);
    }

    fn clear(&self, _param_id: ClapId, _flags: ParamClearFlags) {}
}

impl HostLatencyImpl for MainThread {
    fn changed(&self) {
        Inbox::raise(&self.inbox.latency);
    }
}

impl HostStateImpl for MainThread {
    fn mark_dirty(&self) {
        Inbox::raise(&self.inbox.dirty);
    }
}

impl HostAudioPortsImpl for MainThread {
    fn is_rescan_flag_supported(&self, _flag: AudioPortRescanFlags) -> bool {
        true
    }

    /// New ports take a restart (the backend reads them again at activation).
    fn rescan(&self, flags: AudioPortRescanFlags) {
        if flags.requires_deactivate() {
            Inbox::raise(&self.inbox.restart);
        }
    }
}

impl HostTimerImpl for MainThread {
    fn register_timer(&self, period_ms: u32) -> Result<TimerId, HostError> {
        Ok(self.timers.borrow_mut().add(period_ms))
    }

    fn unregister_timer(&self, timer_id: TimerId) -> Result<(), HostError> {
        match self.timers.borrow_mut().remove(timer_id) {
            true => Ok(()),
            false => Err(HostError::Message("No such timer")),
        }
    }
}

#[cfg(target_os = "linux")]
impl HostPosixFdImpl for MainThread {
    fn register_fd(&self, fd: i32, flags: FdFlags) -> Result<(), HostError> {
        match self.fds.borrow_mut().add(fd, flags) {
            true => Ok(()),
            false => Err(HostError::Message("That file descriptor is already watched")),
        }
    }

    fn modify_fd(&self, fd: i32, flags: FdFlags) -> Result<(), HostError> {
        match self.fds.borrow_mut().modify(fd, flags) {
            true => Ok(()),
            false => Err(HostError::Message("No such file descriptor")),
        }
    }

    fn unregister_fd(&self, fd: i32) -> Result<(), HostError> {
        match self.fds.borrow_mut().remove(fd) {
            true => Ok(()),
            false => Err(HostError::Message("No such file descriptor")),
        }
    }
}

/// The plugin's timers (CLAP timer-support), fired from `Backend::idle`.
#[derive(Default)]
pub struct Timers {
    next_id: u32,
    timers: Vec<Timer>,
}

struct Timer {
    id: TimerId,
    period: Duration,
    due: Instant,
}

impl Timers {
    fn add(&mut self, period_ms: u32) -> TimerId {
        let id = TimerId(self.next_id);
        self.next_id += 1;
        let period = Duration::from_millis(period_ms.max(1) as u64);
        self.timers.push(Timer { id, period, due: Instant::now() + period });
        id
    }

    fn remove(&mut self, id: TimerId) -> bool {
        let before = self.timers.len();
        self.timers.retain(|t| t.id != id);
        self.timers.len() < before
    }

    /// The timers due by `now`, scheduled again.
    pub fn due(&mut self, now: Instant) -> Vec<TimerId> {
        let mut due = Vec::new();
        for timer in self.timers.iter_mut().filter(|t| t.due <= now) {
            due.push(timer.id);
            timer.due = now + timer.period;
        }
        due
    }
}
