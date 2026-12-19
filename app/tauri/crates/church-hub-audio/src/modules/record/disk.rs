//! A recording's disk side: writes the drain's backlog into each track's WAV in batches (everything waiting, up to a
//! second, one write per track every quarter second) and asks for a sync every second (`Syncer`, on a thread of its
//! own), so a crash or a power cut leaves the files playable. It is the only part of a recording that waits on the
//! disk: a slow write only grows the backlog, and a slow sync not even that.
//!
//! Once the drain stops and the backlog is written, it says when every track reads to its end (the stop answers
//! then), then syncs and closes the files, slow on a busy disk, and says so with `record.finished`.

use super::{stall, Shared};
use crate::out::Out;
use audio_io::{Syncer, WavWriter};
use serde_json::json;
use std::sync::atomic::Ordering;
use std::sync::mpsc::{Receiver, Sender, TryRecvError};
use std::sync::Arc;
use std::time::{Duration, Instant};

const WRITE_EVERY: Duration = Duration::from_millis(250);
const SYNC_EVERY: Duration = Duration::from_secs(1);

pub(super) struct Disk {
    pub id: String,
    /// Interleaved chunks from the drain; closed when it stops.
    pub backlog: Receiver<Vec<f32>>,
    pub writers: Vec<WavWriter>,
    /// The most frames one batch takes (a second's worth), so a long backlog is written a piece at a time.
    pub batch_frames: usize,
    pub shared: Arc<Shared>,
    pub out: Out,
    /// The frames written once every track reads to its end (or why not), before the disk sync.
    pub readable: Sender<Result<u64, String>>,
    /// Puts the tracks on the disk every `SYNC_EVERY`, never holding up the writing.
    pub syncer: Syncer,
}

impl Disk {
    /// Writes until the drain stops and its backlog is written, says the tracks are readable, then syncs and closes
    /// the files: the frames on disk, or why it failed (the recording then ends).
    pub fn run(mut self) -> Result<u64, String> {
        let readable = self.write_until_drained().and_then(|written| {
            self.writers
                .iter_mut()
                .try_for_each(|w| w.flush())
                .map(|()| written)
                .map_err(|e| e.to_string())
        });
        // Nobody listens when it ended on its own: the tick reports it then.
        let _ = self.readable.send(readable.clone());
        stall(&self.shared.stall_sync_ms);
        let synced = self.syncer.stop().map_or(Ok(()), Err);
        let finished = synced.and_then(|()| {
            self.writers
                .drain(..)
                .try_for_each(|w| w.finish())
                .map_err(|e| e.to_string())
        });
        let result = readable.and_then(|written| finished.map(|()| written));
        let frames = *result
            .as_ref()
            .unwrap_or(&self.shared.frames.load(Ordering::Relaxed));
        match &result {
            Ok(_) => crate::log!(Info, "recording {}: {frames} frames on disk", self.id),
            Err(e) => crate::log!(
                Error,
                "recording {}: the files could not be closed: {e}",
                self.id
            ),
        }
        self.out.event(
            "record.finished",
            json!({ "id": self.id, "frames": frames, "error": result.as_ref().err() }),
        );
        if result.is_err() {
            self.shared.done.store(true, Ordering::Relaxed);
        }
        result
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
                    writer.flush().map_err(|e| e.to_string())?;
                }
                self.syncer.sync();
                last_sync = Instant::now();
            }
            if let Some(e) = self.syncer.failed() {
                return Err(format!("Putting the tracks on the disk: {e}"));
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
