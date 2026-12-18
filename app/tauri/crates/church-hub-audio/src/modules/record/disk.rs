//! A recording's disk side: writes the drain's backlog into each track's WAV in batches (everything waiting, up to a
//! second, one write per track every quarter second) and syncs the files every second, so a crash or a power cut
//! leaves them playable. It is the only part of a recording that waits on the disk: a slow write or sync only grows
//! the backlog.

use super::Shared;
use audio_io::WavWriter;
use std::sync::atomic::Ordering;
use std::sync::mpsc::{Receiver, TryRecvError};
use std::sync::Arc;
use std::time::{Duration, Instant};

const WRITE_EVERY: Duration = Duration::from_millis(250);
const SYNC_EVERY: Duration = Duration::from_secs(1);

pub(super) struct Disk {
    /// Interleaved chunks from the drain; closed when it stops.
    pub backlog: Receiver<Vec<f32>>,
    pub writers: Vec<WavWriter>,
    /// The most frames one batch takes (a second's worth), so a long backlog is written a piece at a time.
    pub batch_frames: usize,
    pub shared: Arc<Shared>,
}

impl Disk {
    /// Writes until the drain stops and its backlog is written, then finishes the files: the frames written, or why
    /// it failed (the recording then ends).
    pub fn run(mut self) -> Result<u64, String> {
        let result = self.write_until_drained();
        let finished = self
            .writers
            .drain(..)
            .try_for_each(|w| w.finish())
            .map_err(|e| e.to_string());
        if result.is_err() || finished.is_err() {
            self.shared.done.store(true, Ordering::Relaxed);
        }
        let written = result?;
        finished?;
        Ok(written)
    }

    fn write_until_drained(&mut self) -> Result<u64, String> {
        let tracks = self.writers.len();
        let mut mono: Vec<Vec<f32>> = vec![Vec::new(); tracks];
        let mut written = self.writers.first().map_or(0, |w| w.frames());
        let mut last_sync = Instant::now();
        loop {
            let (frames, ended) = self.take_batch(&mut mono);
            if frames > 0 {
                for (t, (writer, samples)) in self.writers.iter_mut().zip(&mono).enumerate() {
                    writer
                        .write(samples)
                        .map_err(|e| format!("Writing track {}: {e}", t + 1))?;
                }
                mono.iter_mut().for_each(Vec::clear);
                self.shared
                    .backlog
                    .fetch_sub(frames as u64, Ordering::Relaxed);
                written += frames as u64;
            }
            if last_sync.elapsed() >= SYNC_EVERY {
                for writer in self.writers.iter_mut() {
                    writer.sync().map_err(|e| e.to_string())?;
                }
                last_sync = Instant::now();
            }
            if ended {
                return Ok(written);
            }
            // A full batch: more is waiting, so straight on.
            if frames < self.batch_frames {
                std::thread::sleep(WRITE_EVERY);
            }
        }
    }

    /// Splits the chunks waiting, up to a batch, into one run of samples per track: the frames taken, and whether
    /// the drain has stopped and everything it sent is taken.
    fn take_batch(&self, mono: &mut [Vec<f32>]) -> (usize, bool) {
        let tracks = mono.len().max(1);
        let mut frames = 0;
        while frames < self.batch_frames {
            match self.backlog.try_recv() {
                Ok(chunk) => {
                    for (t, track) in mono.iter_mut().enumerate() {
                        track.extend(chunk.iter().skip(t).step_by(tracks));
                    }
                    frames += chunk.len() / tracks;
                }
                Err(TryRecvError::Empty) => return (frames, false),
                Err(TryRecvError::Disconnected) => return (frames, true),
            }
        }
        (frames, false)
    }
}
