//! A tap copies some of a stream's channels out of the audio thread, interleaved, into a ring a worker thread reads
//! (a recording's file writer, a meter). When the worker falls behind, the frames that don't fit are dropped and
//! counted, never waited for.

use crate::block::Block;
use crate::graph::Node;
use serde::Deserialize;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

#[derive(Debug, Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TapSource {
    /// What the device records (its inputs).
    Input,
    /// What the stream sends to the device (after every node before this one).
    Output,
}

/// Shared between both ends.
#[derive(Default)]
struct TapState {
    dropped_frames: AtomicU64,
    /// The stream position of the first frame copied (u64::MAX until then).
    start_position: AtomicU64,
}

/// The audio-thread end: a graph node.
pub struct Tap {
    channels: Box<[usize]>,
    source: TapSource,
    ring: rtrb::Producer<f32>,
    state: Arc<TapState>,
}

/// The worker end.
pub struct TapReader {
    ring: rtrb::Consumer<f32>,
    pub channels: usize,
    state: Arc<TapState>,
    read_frames: u64,
}

impl Tap {
    /// Copies `channels` (indexes into the block's input or output) through a ring of `capacity_frames`.
    pub fn new(
        channels: Vec<usize>,
        source: TapSource,
        capacity_frames: usize,
    ) -> (Tap, TapReader) {
        let width = channels.len().max(1);
        let (ring, reader) = rtrb::RingBuffer::new(capacity_frames.max(1) * width);
        let state = Arc::new(TapState {
            dropped_frames: AtomicU64::new(0),
            start_position: AtomicU64::new(u64::MAX),
        });
        let count = channels.len();
        (
            Tap {
                channels: channels.into_boxed_slice(),
                source,
                ring,
                state: state.clone(),
            },
            TapReader {
                ring: reader,
                channels: count,
                state,
                read_frames: 0,
            },
        )
    }
}

impl Node for Tap {
    fn process(&mut self, block: &mut Block) {
        let width = self.channels.len();
        if width == 0 {
            return;
        }
        let frames = (self.ring.slots() / width).min(block.frames);
        if frames < block.frames {
            self.state
                .dropped_frames
                .fetch_add((block.frames - frames) as u64, Ordering::Relaxed);
        }
        if frames == 0 {
            return;
        }
        let _ = self.state.start_position.compare_exchange(
            u64::MAX,
            block.position,
            Ordering::Relaxed,
            Ordering::Relaxed,
        );
        let Ok(mut chunk) = self.ring.write_chunk(frames * width) else {
            return;
        };
        let (a, b) = chunk.as_mut_slices();
        for (i, slot) in a.iter_mut().chain(b.iter_mut()).enumerate() {
            let (frame, c) = (i / width, self.channels[i % width]);
            *slot = match self.source {
                TapSource::Input => block.input.get(c).map_or(0.0, |ch| ch[frame]),
                TapSource::Output => block.output.get(c).map_or(0.0, |ch| ch[frame]),
            };
        }
        chunk.commit_all();
    }
}

/// A tap's counters, readable from any thread while the reader is busy elsewhere.
#[derive(Clone)]
pub struct TapCounters(Arc<TapState>);

impl TapCounters {
    pub fn dropped_frames(&self) -> u64 {
        self.0.dropped_frames.load(Ordering::Relaxed)
    }
}

impl TapReader {
    pub fn counters(&self) -> TapCounters {
        TapCounters(self.state.clone())
    }

    /// Moves every whole frame waiting into `out` (interleaved), returning how many frames.
    pub fn read_into(&mut self, out: &mut Vec<f32>) -> usize {
        let width = self.channels.max(1);
        let available = self.ring.slots() - self.ring.slots() % width;
        let Ok(chunk) = self.ring.read_chunk(available) else {
            return 0;
        };
        let (a, b) = chunk.as_slices();
        out.extend_from_slice(a);
        out.extend_from_slice(b);
        chunk.commit_all();
        self.read_frames += (available / width) as u64;
        available / width
    }

    /// The stream position of the next frame `read_into` gives, once the tap has its first. Lost frames count from when
    /// they were lost, a little before the reader is there.
    pub fn position(&self) -> Option<u64> {
        Some(self.start_position()? + self.read_frames + self.dropped_frames())
    }

    /// Frames lost because the reader fell behind.
    pub fn dropped_frames(&self) -> u64 {
        self.state.dropped_frames.load(Ordering::Relaxed)
    }

    /// Whether the stream is gone, or the tap was taken off it: nothing more comes.
    pub fn is_over(&self) -> bool {
        self.ring.is_abandoned()
    }

    /// The stream position of the tap's first frame, once it has one.
    pub fn start_position(&self) -> Option<u64> {
        Some(self.state.start_position.load(Ordering::Relaxed)).filter(|p| *p != u64::MAX)
    }
}
