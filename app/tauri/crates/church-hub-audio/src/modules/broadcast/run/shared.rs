//! What the mix thread publishes for the control side and the meter thread: its health as atomics, and the last
//! levels (every 50 ms) behind a lock only those two take, never the audio callback.

use serde::Serialize;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::Mutex;

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelLevels {
    /// Peaks since the last publication, linear.
    pub peak_in: f32,
    pub peak_out: f32,
    /// Mean square before the inserts (the detector's feed).
    pub power_in: f32,
    pub on_air: f32,
}

#[derive(Debug, Clone, Default)]
pub struct Levels {
    pub channels: Vec<ChannelLevels>,
    pub groups: Vec<[f32; 2]>,
    pub fx: Vec<[f32; 2]>,
    pub master: [f32; 2],
    /// Counts up with every publication, so a reader knows it's new.
    pub seq: u64,
}

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Loudness {
    pub momentary_lufs: f64,
    pub short_term_lufs: f64,
    pub integrated_lufs: f64,
    pub range_lu: f64,
    pub true_peak_dbtp: f64,
}

/// Before the first measurement: silence.
impl Default for Loudness {
    fn default() -> Self {
        Self {
            momentary_lufs: SILENT_LUFS,
            short_term_lufs: SILENT_LUFS,
            integrated_lufs: SILENT_LUFS,
            range_lu: 0.0,
            true_peak_dbtp: -200.0,
        }
    }
}

/// The least loudness it says.
pub const SILENT_LUFS: f64 = -70.0;

#[derive(Default)]
pub struct Shared {
    pub stop: AtomicBool,
    pub meters_on: AtomicBool,
    pub reset_loudness: AtomicBool,
    /// A block's processing time in percent of its length (f32 bits): smoothed, and the worst since read.
    pub cpu: AtomicU32,
    pub cpu_peak: AtomicU32,
    /// Blocks that took longer than their own length.
    pub slow_blocks: AtomicU64,
    /// Input frames the tap lost because the mix thread fell behind, since the start.
    pub dropped_frames: AtomicU64,
    pub blocks: AtomicU64,
    /// The playback's position in frames, and its length (0: none).
    pub play_position: AtomicU64,
    pub play_length: AtomicU64,
    pub levels: Mutex<Levels>,
    pub loudness: Mutex<Loudness>,
}

impl Shared {
    pub fn record_cpu(&self, percent: f32) {
        let average = f32::from_bits(self.cpu.load(Ordering::Relaxed));
        self.cpu.store(
            (average + 0.05 * (percent - average)).to_bits(),
            Ordering::Relaxed,
        );
        super::super::graph::store_max(&self.cpu_peak, percent);
    }

    pub fn cpu(&self) -> (f32, f32) {
        (
            f32::from_bits(self.cpu.load(Ordering::Relaxed)),
            f32::from_bits(self.cpu_peak.swap(0, Ordering::Relaxed)),
        )
    }

    pub fn levels(&self) -> Levels {
        self.levels.lock().expect("levels lock").clone()
    }

    pub fn loudness(&self) -> Loudness {
        *self.loudness.lock().expect("loudness lock")
    }
}
