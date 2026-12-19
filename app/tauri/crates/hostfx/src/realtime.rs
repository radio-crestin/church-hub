//! What keeps the engine's audio threads on time, besides the work being small:
//!
//! - `ProAudio`: the calling thread runs ahead of ordinary work, so a busy OBS, browser or GPU driver can't starve
//!   it. On Windows it joins the multimedia class scheduler (MMCSS) as "Pro Audio" (plain thread priority when the
//!   service is off); on macOS it takes the user-interactive QoS class; on Linux a higher nice for a worker (never a
//!   realtime policy, which could outrank the device threads), SCHED_FIFO for a critical thread when the user may
//!   have it without a CPU-time limit (an audio group's rtprio), else a higher nice when allowed. Never root, never an
//!   error: a thread the system won't raise runs at normal priority.
//! - `RamHold`: while the engine runs, the process keeps a hard minimum working set (what it uses now plus a share
//!   of the free RAM), so Windows can't page out what the audio threads touch when memory gets tight.
//!
//! A GPU is deliberately not used: a round trip per 10 ms block adds driver jitter, and the whole mix costs a few
//! percent of one core.

/// The calling thread's place in the multimedia scheduler, given back when this is dropped (on the same thread).
pub struct ProAudio {
    #[cfg(windows)]
    handle: windows_sys::Win32::Foundation::HANDLE,
    #[cfg(target_os = "macos")]
    previous: Option<libc::qos_class_t>,
    #[cfg(target_os = "linux")]
    previous: Option<linux::Previous>,
    /// Joined MMCSS (false: fell back to plain thread priority).
    pub mmcss: bool,
    /// The thread runs above normal priority.
    pub raised: bool,
}

impl ProAudio {
    /// `critical` for the thread that must finish every block (the mix), high for helpers that have slack (workers).
    pub fn join(critical: bool) -> Self {
        #[cfg(windows)]
        unsafe {
            use windows_sys::Win32::System::Threading::*;
            let task: Vec<u16> = "Pro Audio\0".encode_utf16().collect();
            let mut index = 0u32;
            let handle = AvSetMmThreadCharacteristicsW(task.as_ptr(), &mut index);
            if !handle.is_null() {
                AvSetMmThreadPriority(handle, if critical { AVRT_PRIORITY_CRITICAL } else { AVRT_PRIORITY_HIGH });
                return Self { handle, mmcss: true, raised: true };
            }
            let raised = SetThreadPriority(GetCurrentThread(), if critical { THREAD_PRIORITY_TIME_CRITICAL } else { THREAD_PRIORITY_HIGHEST }) != 0;
            Self { handle: std::ptr::null_mut(), mmcss: false, raised }
        }
        #[cfg(target_os = "macos")]
        {
            // The highest class an app may take by itself; a time-constraint policy would demote a worker whose
            // model runs past its quantum.
            let _ = critical;
            // SAFETY: reads and sets the calling thread's own QoS class.
            unsafe {
                let (mut class, mut relative) = (libc::qos_class_t::QOS_CLASS_UNSPECIFIED, 0);
                let previous = (libc::pthread_get_qos_class_np(libc::pthread_self(), &mut class, &mut relative) == 0).then_some(class);
                let raised = libc::pthread_set_qos_class_self_np(libc::qos_class_t::QOS_CLASS_USER_INTERACTIVE, 0) == 0;
                Self { previous: previous.filter(|_| raised), mmcss: false, raised }
            }
        }
        #[cfg(target_os = "linux")]
        {
            let previous = linux::raise(critical);
            Self { raised: previous.is_some(), previous, mmcss: false }
        }
        #[cfg(not(any(windows, target_os = "macos", target_os = "linux")))]
        {
            let _ = critical;
            Self { mmcss: false, raised: false }
        }
    }
}

#[cfg(target_os = "linux")]
mod linux {
    /// What the thread had before it was raised.
    pub enum Previous {
        Scheduler(libc::c_int, libc::sched_param),
        Nice(libc::c_int),
    }

    /// A `critical` thread: SCHED_FIFO when RLIMIT_RTPRIO allows it and RLIMIT_RTTIME can't kill the process for a
    /// long model run (as RealtimeKit's grant could). A worker never takes a realtime policy: the device threads'
    /// priority isn't ours to read (cpal promotes its own, to FIFO 10 or not at all), and a FIFO worker at or above
    /// it, or above an unpromoted device thread, would keep the callback off its core through a long model frame.
    /// It takes a lower nice value instead, when RLIMIT_NICE allows it. None: neither.
    pub fn raise(critical: bool) -> Option<Previous> {
        // SAFETY: reads limits and changes the calling thread's own scheduling; failures are returned, not raised.
        unsafe {
            let limit = |resource| {
                let mut limit = libc::rlimit { rlim_cur: 0, rlim_max: 0 };
                (libc::getrlimit(resource, &mut limit) == 0).then_some(limit.rlim_cur)
            };
            let rtprio = limit(libc::RLIMIT_RTPRIO).unwrap_or(0);
            if critical && rtprio > 0 && limit(libc::RLIMIT_RTTIME) == Some(libc::RLIM_INFINITY) {
                let thread = libc::pthread_self();
                let (mut policy, mut param) = (0, std::mem::zeroed::<libc::sched_param>());
                if libc::pthread_getschedparam(thread, &mut policy, &mut param) == 0 {
                    let priority = (40 as libc::rlim_t).min(rtprio).min(libc::sched_get_priority_max(libc::SCHED_FIFO).max(1) as libc::rlim_t) as libc::c_int;
                    let fifo = libc::sched_param { sched_priority: priority };
                    if libc::pthread_setschedparam(thread, libc::SCHED_FIFO, &fifo) == 0 {
                        return Some(Previous::Scheduler(policy, param));
                    }
                }
            }
            // The thread's own nice value (Linux keeps one per thread): getpriority can't fail for it.
            let tid = libc::gettid() as libc::id_t;
            let nice = libc::getpriority(libc::PRIO_PROCESS, tid);
            let wanted = if critical { -15 } else { -10 };
            (wanted < nice && libc::setpriority(libc::PRIO_PROCESS, tid, wanted) == 0).then_some(Previous::Nice(nice))
        }
    }

    pub fn restore(previous: &Previous) {
        // SAFETY: the calling thread's own scheduling, as it was.
        unsafe {
            match previous {
                Previous::Scheduler(policy, param) => {
                    libc::pthread_setschedparam(libc::pthread_self(), *policy, param);
                }
                Previous::Nice(nice) => {
                    libc::setpriority(libc::PRIO_PROCESS, libc::gettid() as libc::id_t, *nice);
                }
            }
        }
    }
}

impl Drop for ProAudio {
    fn drop(&mut self) {
        #[cfg(windows)]
        if !self.handle.is_null() {
            unsafe { windows_sys::Win32::System::Threading::AvRevertMmThreadCharacteristics(self.handle) };
        }
        #[cfg(target_os = "macos")]
        if let Some(class) = self.previous {
            // SAFETY: the calling thread's own QoS class, as it was.
            unsafe { libc::pthread_set_qos_class_self_np(class, 0) };
        }
        #[cfg(target_os = "linux")]
        if let Some(previous) = &self.previous {
            linux::restore(previous);
        }
    }
}

/// A hard minimum working set for the process while it lives; the previous limits come back when it is dropped.
pub struct RamHold {
    #[cfg(windows)]
    previous: (usize, usize),
    /// Bytes held in RAM.
    pub bytes: usize,
}

impl RamHold {
    /// Holds what the process uses now plus `headroom` bytes (at most a quarter of the free RAM).
    pub fn new(headroom: usize) -> Result<Self, String> {
        #[cfg(windows)]
        unsafe {
            use windows_sys::Win32::System::Memory::*;
            use windows_sys::Win32::System::ProcessStatus::{GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS};
            use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
            use windows_sys::Win32::System::Threading::GetCurrentProcess;
            let process = GetCurrentProcess();
            let mut counters: PROCESS_MEMORY_COUNTERS = std::mem::zeroed();
            counters.cb = std::mem::size_of::<PROCESS_MEMORY_COUNTERS>() as u32;
            if GetProcessMemoryInfo(process, &mut counters, counters.cb) == 0 {
                return Err(format!("could not read the process's memory: {}", std::io::Error::last_os_error()));
            }
            let mut status: MEMORYSTATUSEX = std::mem::zeroed();
            status.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
            let free = if GlobalMemoryStatusEx(&mut status) != 0 { status.ullAvailPhys as usize } else { 0 };
            let (mut min, mut max, mut flags) = (0usize, 0usize, 0u32);
            GetProcessWorkingSetSizeEx(process, &mut min, &mut max, &mut flags);
            let bytes = counters.WorkingSetSize + headroom.min(free / 4);
            if SetProcessWorkingSetSizeEx(process, bytes, max.max(bytes * 2), QUOTA_LIMITS_HARDWS_MIN_ENABLE | QUOTA_LIMITS_HARDWS_MAX_DISABLE) == 0 {
                return Err(format!("Windows refused to hold {} MB in RAM: {}", bytes >> 20, std::io::Error::last_os_error()));
            }
            Ok(Self { previous: (min, max), bytes })
        }
        #[cfg(not(windows))]
        {
            let _ = headroom;
            Ok(Self { bytes: 0 })
        }
    }
}

impl Drop for RamHold {
    fn drop(&mut self) {
        #[cfg(windows)]
        unsafe {
            use windows_sys::Win32::System::Memory::*;
            let process = windows_sys::Win32::System::Threading::GetCurrentProcess();
            SetProcessWorkingSetSizeEx(process, self.previous.0, self.previous.1, QUOTA_LIMITS_HARDWS_MIN_DISABLE | QUOTA_LIMITS_HARDWS_MAX_DISABLE);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_thread_joins_the_pro_audio_scheduler_and_leaves_it() {
        let (joined, raised) = std::thread::spawn(|| {
            let scheduler = ProAudio::join(true);
            (scheduler.mmcss, scheduler.raised)
        })
        .join()
        .unwrap();
        // MMCSS runs on every Windows desktop; elsewhere the thread is raised as far as the user may.
        assert_eq!(joined, cfg!(windows));
        assert!(raised || !cfg!(any(windows, target_os = "macos")), "Windows and macOS always raise a thread");
    }

    #[test]
    fn the_ram_hold_covers_what_the_process_uses() {
        let hold = RamHold::new(64 << 20).unwrap();
        if cfg!(windows) {
            assert!(hold.bytes > 64 << 20, "{} bytes", hold.bytes);
        }
    }
}
