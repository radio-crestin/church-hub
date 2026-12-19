//! A recording's drain: every 10 ms it moves what the tap copied out of the audio thread into the disk's backlog,
//! metering it on the way. It never waits on the disk (a sync of 32 files can take seconds on a busy machine), so a
//! slow disk only grows the backlog instead of backing up into the tap. The backlog holds up to a minute; what
//! doesn't fit is dropped and counted, never waited for.

use super::{stall, Shared};
use crate::out::Out;
use audio_io::TapReader;
use serde_json::json;
use std::sync::atomic::Ordering;
use std::sync::mpsc::Sender;
use std::sync::Arc;
use std::time::{Duration, Instant};

const DRAIN_EVERY: Duration = Duration::from_millis(10);

pub(super) struct Drain {
    pub id: String,
    pub reader: TapReader,
    /// Interleaved chunks to the disk thread.
    pub disk: Sender<Vec<f32>>,
    /// The most frames the backlog holds.
    pub backlog_limit: u64,
    pub shared: Arc<Shared>,
    pub out: Out,
    pub levels_every: Duration,
    pub sample_rate: u32,
}

impl Drain {
    pub fn run(mut self) {
        let period = self.sample_rate as u64 * DRAIN_EVERY.as_millis() as u64 / 1000;
        // Its own realtime priority, so a busy machine can't keep it off the CPU while the tap fills; its work per
        // period is a copy.
        audio_io::realtime::promote_current_thread(period as u32, self.sample_rate);
        let tracks = self.reader.channels.max(1);
        let mut peaks = vec![0f32; tracks];
        let mut last_levels = Instant::now();
        loop {
            let stopping = self.shared.stop.load(Ordering::Relaxed);
            if stopping {
                stall(&self.shared.stall_drain_ms);
            }
            let mut chunk = Vec::new();
            let frames = self.reader.read_into(&mut chunk) as u64;
            for (i, sample) in chunk.iter().enumerate() {
                let peak = &mut peaks[i % tracks];
                *peak = peak.max(sample.abs());
            }
            if frames > 0
                && !self.shared.paused.load(Ordering::Relaxed)
                && !self.queue(chunk, frames)
            {
                return;
            }
            if !self.levels_every.is_zero() && last_levels.elapsed() >= self.levels_every {
                self.send_levels(&peaks);
                peaks.iter_mut().for_each(|p| *p = 0.0);
                last_levels = Instant::now();
            }
            if stopping {
                return;
            }
            std::thread::sleep(DRAIN_EVERY);
        }
    }

    /// Hands `chunk` to the disk, or drops it (counted) when the backlog is full; false once the disk has ended.
    fn queue(&mut self, chunk: Vec<f32>, frames: u64) -> bool {
        let shared = &self.shared;
        if shared.backlog.load(Ordering::Relaxed) + frames > self.backlog_limit {
            if shared.backlog_dropped.fetch_add(frames, Ordering::Relaxed) == 0 {
                crate::log!(
                    Error,
                    "recording {}: the disk is a minute behind, frames are being dropped",
                    self.id
                );
            }
            return true;
        }
        shared.backlog.fetch_add(frames, Ordering::Relaxed);
        shared.frames.fetch_add(frames, Ordering::Relaxed);
        self.disk.send(chunk).is_ok()
    }

    fn send_levels(&self, peaks: &[f32]) {
        let db: Vec<f32> = peaks
            .iter()
            .map(|p| ((20.0 * p.max(1e-6).log10()) * 10.0).round() / 10.0)
            .collect();
        let dropped =
            self.reader.dropped_frames() + self.shared.backlog_dropped.load(Ordering::Relaxed);
        self.out.event(
            "record.levels",
            json!({
                "id": self.id,
                "peaks": db,
                "frames": self.shared.frames.load(Ordering::Relaxed),
                "droppedFrames": dropped,
            }),
        );
    }
}
