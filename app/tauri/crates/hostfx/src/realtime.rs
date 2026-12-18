//! What keeps the broadcast's threads on time on Windows, besides the work being small:
//!
//! - `ProAudio`: the calling thread joins the multimedia class scheduler (MMCSS) as "Pro Audio", so it runs ahead of
//!   ordinary work and a busy OBS, browser or GPU driver can't starve it. Plain thread priority when the service is off.
//! - `RamHold`: while the broadcast runs, the process keeps a hard minimum working set (what it uses now plus a share
//!   of the free RAM), so Windows can't page out what the audio threads touch when memory gets tight.
//!
//! A GPU is deliberately not used: a round trip per 10 ms block adds driver jitter, and the whole mix costs a few
//! percent of one core.

/// The calling thread's place in the multimedia scheduler, given back when this is dropped (on the same thread).
pub struct ProAudio {
    #[cfg(windows)]
    handle: windows_sys::Win32::Foundation::HANDLE,
    /// Joined MMCSS (false: fell back to plain thread priority).
    pub mmcss: bool,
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
                return Self { handle, mmcss: true };
            }
            SetThreadPriority(GetCurrentThread(), if critical { THREAD_PRIORITY_TIME_CRITICAL } else { THREAD_PRIORITY_HIGHEST });
            Self { handle: std::ptr::null_mut(), mmcss: false }
        }
        #[cfg(not(windows))]
        {
            let _ = critical;
            Self { mmcss: false }
        }
    }
}

impl Drop for ProAudio {
    fn drop(&mut self) {
        #[cfg(windows)]
        if !self.handle.is_null() {
            unsafe { windows_sys::Win32::System::Threading::AvRevertMmThreadCharacteristics(self.handle) };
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
        let joined = std::thread::spawn(|| ProAudio::join(true).mmcss).join().unwrap();
        // MMCSS runs on every Windows desktop; elsewhere the fallback is plain priority.
        assert_eq!(joined, cfg!(windows));
    }

    #[test]
    fn the_ram_hold_covers_what_the_process_uses() {
        let hold = RamHold::new(64 << 20).unwrap();
        if cfg!(windows) {
            assert!(hold.bytes > 64 << 20, "{} bytes", hold.bytes);
        }
    }
}
