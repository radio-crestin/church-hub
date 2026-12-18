//! The realtime scheduler for the audio threads this crate runs itself (the null device's clock): MMCSS "Pro Audio"
//! on Windows, a Mach time-constraint policy on macOS, SCHED_FIFO (or RealtimeKit's grant) on Linux. cpal's own
//! callback threads are promoted by cpal (its `realtime` feature); CoreAudio's already are.

/// Promotes the calling thread for a period of `frames` at `sample_rate`; false when the system refused (the thread
/// keeps running at normal priority, which is fine for the null device).
pub fn promote_current_thread(frames: u32, sample_rate: u32) -> bool {
    match audio_thread_priority::promote_current_thread_to_real_time(frames, sample_rate) {
        // Held for the thread's life: the handle only demotes it when passed back. Linux's has no Drop, the
        // others' may: forgotten on every OS alike.
        #[allow(clippy::forget_non_drop)]
        Ok(handle) => {
            std::mem::forget(handle);
            true
        }
        Err(error) => {
            eprintln!("audio-io: realtime priority refused: {error}");
            false
        }
    }
}
