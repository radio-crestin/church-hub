//! What a stream's callbacks count, read by the daemon's status and the watchdog without stopping them.

use serde::Serialize;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};

#[derive(Default)]
pub struct StreamStats {
    /// The device went away (unplugged, powered off): the stream is dead.
    pub gone: AtomicBool,
    /// The stream must be rebuilt (its sample rate or format changed under it).
    pub invalidated: AtomicBool,
    /// Xruns the driver reported.
    pub xruns: AtomicU64,
    /// The output wanted input that hadn't arrived (duplex): a block of silence was used instead.
    pub underruns: AtomicU64,
    /// Input was dropped: the duplex ring overflowed or ran ahead of the output.
    pub overruns: AtomicU64,
    /// Callbacks that took longer than their period.
    pub late_callbacks: AtomicU64,
    pub callbacks: AtomicU64,
    pub frames: AtomicU64,
    /// Share of the period spent in the callback: smoothed average and the peak since last read (f32 bits).
    pub load_avg: AtomicU32,
    pub load_peak: AtomicU32,
    /// Frames the host handed over in the last callback (the buffer size actually in use).
    pub last_callback_frames: AtomicU32,
    /// Duplex: input frames held in hand before the output uses them.
    pub cushion_frames: AtomicU32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StatsSnapshot {
    pub gone: bool,
    pub invalidated: bool,
    pub xruns: u64,
    pub underruns: u64,
    pub overruns: u64,
    pub late_callbacks: u64,
    pub callbacks: u64,
    pub frames: u64,
    pub cpu_load: f32,
    pub cpu_load_peak: f32,
    pub callback_frames: u32,
    pub cushion_frames: u32,
}

impl StreamStats {
    /// Records one callback that handled `frames` in `load` of its period.
    pub(crate) fn record(&self, frames: usize, load: f32) {
        let average = f32::from_bits(self.load_avg.load(Ordering::Relaxed));
        self.load_avg
            .store((average * 0.99 + load * 0.01).to_bits(), Ordering::Relaxed);
        if load > f32::from_bits(self.load_peak.load(Ordering::Relaxed)) {
            self.load_peak.store(load.to_bits(), Ordering::Relaxed);
        }
        if load > 1.0 {
            self.late_callbacks.fetch_add(1, Ordering::Relaxed);
        }
        self.callbacks.fetch_add(1, Ordering::Relaxed);
        self.frames.fetch_add(frames as u64, Ordering::Relaxed);
        self.last_callback_frames
            .store(frames as u32, Ordering::Relaxed);
    }

    /// The counters now; the load peak starts again from zero.
    pub fn snapshot(&self) -> StatsSnapshot {
        let read = |a: &AtomicU64| a.load(Ordering::Relaxed);
        StatsSnapshot {
            gone: self.gone.load(Ordering::Relaxed),
            invalidated: self.invalidated.load(Ordering::Relaxed),
            xruns: read(&self.xruns),
            underruns: read(&self.underruns),
            overruns: read(&self.overruns),
            late_callbacks: read(&self.late_callbacks),
            callbacks: read(&self.callbacks),
            frames: read(&self.frames),
            cpu_load: f32::from_bits(self.load_avg.load(Ordering::Relaxed)),
            cpu_load_peak: f32::from_bits(self.load_peak.swap(0, Ordering::Relaxed)),
            callback_frames: self.last_callback_frames.load(Ordering::Relaxed),
            cushion_frames: self.cushion_frames.load(Ordering::Relaxed),
        }
    }
}
