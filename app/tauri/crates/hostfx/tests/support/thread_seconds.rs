//! What a piece of work costs, for the tests that hold it to a limit (Host FX's effects, the desktop shell's scrubber).

/// Seconds of processor time this thread has used: without the time it stood waiting for a processor that other
/// programs held. Both readings of a measurement come from one thread.
#[cfg(target_os = "linux")]
pub fn thread_seconds() -> f64 {
    let mut time = libc::timespec { tv_sec: 0, tv_nsec: 0 };
    // SAFETY: `time` is a valid timespec to write to.
    assert_eq!(unsafe { libc::clock_gettime(libc::CLOCK_THREAD_CPUTIME_ID, &mut time) }, 0);
    time.tv_sec as f64 + time.tv_nsec as f64 * 1e-9
}

/// The full tests run these on Linux; run by hand elsewhere, they go by the clock on the wall.
#[cfg(not(target_os = "linux"))]
pub fn thread_seconds() -> f64 {
    static START: std::sync::OnceLock<std::time::Instant> = std::sync::OnceLock::new();
    START.get_or_init(std::time::Instant::now).elapsed().as_secs_f64()
}
