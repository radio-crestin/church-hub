//! The plugin host's audio thread: real-time priority, and counting the memory allocations a
//! plugin makes while processing (they can stall the audio thread: a real-time-safety check).
//!
//! Allocations are counted on macOS through libmalloc's `malloc_logger` hook, which sees every
//! malloc and free in the process; elsewhere they aren't counted (None).

use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};

/// Which counter a thread's allocations go to.
#[derive(Debug, Clone, Copy)]
pub enum Counter {
    /// The live audio thread.
    Audio = 0,
    /// The test run before going live.
    Probe = 1,
}

static THREADS: [AtomicUsize; 2] = [AtomicUsize::new(0), AtomicUsize::new(0)];
static COUNTS: [AtomicU64; 2] = [AtomicU64::new(0), AtomicU64::new(0)];

#[cfg(target_os = "macos")]
mod hook {
    use super::*;

    type Logger = unsafe extern "C" fn(u32, usize, usize, usize, usize, u32);
    extern "C" {
        static mut malloc_logger: Option<Logger>;
    }
    const ALLOCATE: u32 = 2;
    const DEALLOCATE: u32 = 4;

    unsafe extern "C" fn log(kind: u32, _: usize, _: usize, _: usize, _: usize, _: u32) {
        if kind & (ALLOCATE | DEALLOCATE) == 0 {
            return;
        }
        let me = libc::pthread_self() as usize;
        for (thread, count) in THREADS.iter().zip(&COUNTS) {
            if thread.load(Ordering::Relaxed) == me {
                count.fetch_add(1, Ordering::Relaxed);
            }
        }
    }

    pub fn install() -> bool {
        unsafe {
            let slot = &raw mut malloc_logger;
            if (*slot).is_none() {
                *slot = Some(log);
            }
        }
        true
    }

    pub fn current_thread() -> usize {
        unsafe { libc::pthread_self() as usize }
    }
}

#[cfg(not(target_os = "macos"))]
mod hook {
    pub fn install() -> bool {
        false
    }

    pub fn current_thread() -> usize {
        0
    }
}

static COUNTING: std::sync::OnceLock<bool> = std::sync::OnceLock::new();

/// Starts counting this thread's allocations into `counter`. False where they can't be counted.
pub fn count_this_thread(counter: Counter) -> bool {
    let counting = *COUNTING.get_or_init(hook::install);
    if counting {
        THREADS[counter as usize].store(hook::current_thread(), Ordering::Relaxed);
    }
    counting
}

pub fn stop_counting(counter: Counter) {
    THREADS[counter as usize].store(0, Ordering::Relaxed);
}

/// Allocations and frees counted so far, or None where they aren't counted.
pub fn allocations(counter: Counter) -> Option<u64> {
    COUNTING.get().copied().unwrap_or(false).then(|| COUNTS[counter as usize].load(Ordering::Relaxed))
}

/// Gives this thread real-time priority, as an audio thread: the plugin's processing mustn't wait
/// behind ordinary work.
pub fn make_realtime() {
    #[cfg(target_os = "macos")]
    unsafe {
        #[repr(C)]
        struct TimeConstraint {
            period: u32,
            computation: u32,
            constraint: u32,
            preemptible: i32,
        }
        #[repr(C)]
        struct Timebase {
            numer: u32,
            denom: u32,
        }
        extern "C" {
            fn mach_timebase_info(info: *mut Timebase) -> i32;
            fn mach_thread_self() -> u32;
            fn thread_policy_set(thread: u32, flavor: u32, policy: *const TimeConstraint, count: u32) -> i32;
        }
        const THREAD_TIME_CONSTRAINT_POLICY: u32 = 2;
        let mut timebase = Timebase { numer: 0, denom: 0 };
        mach_timebase_info(&mut timebase);
        let ticks = |nanos: f64| (nanos * timebase.denom as f64 / timebase.numer.max(1) as f64) as u32;
        // About a 128-sample block at 48 kHz: the hint, not a limit.
        let policy = TimeConstraint { period: ticks(2_666_666.0), computation: ticks(500_000.0), constraint: ticks(2_666_666.0), preemptible: 1 };
        thread_policy_set(mach_thread_self(), THREAD_TIME_CONSTRAINT_POLICY, &policy, 4);
    }
    // Never a realtime policy on Linux: the device callback runs at FIFO 10 at most (cpal's), and a plug-in thread
    // above it that runs away would keep that callback, and the recorder sharing it, off its core. A lower nice
    // value instead, when RLIMIT_NICE allows it (as the engine's own workers take).
    #[cfg(target_os = "linux")]
    unsafe {
        libc::setpriority(libc::PRIO_PROCESS, libc::gettid() as libc::id_t, -10);
    }
    #[cfg(windows)]
    unsafe {
        use windows_sys::Win32::System::Threading::{GetCurrentThread, SetThreadPriority, THREAD_PRIORITY_TIME_CRITICAL};
        SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_TIME_CRITICAL);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allocations_on_a_counted_thread_are_counted() {
        std::thread::spawn(|| {
            if !count_this_thread(Counter::Probe) {
                return;
            }
            let before = allocations(Counter::Probe).unwrap();
            std::hint::black_box(vec![1u8; 100]);
            let after = allocations(Counter::Probe).unwrap();
            stop_counting(Counter::Probe);
            assert!(after - before >= 2, "an allocation and a free");
        })
        .join()
        .unwrap();
    }
}
