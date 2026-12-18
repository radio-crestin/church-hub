//! A feed plays interleaved frames a worker thread reads (a recording's tracks from disk) into some of a stream's
//! outputs, each with its own gain; the other end of a tap. When the worker falls behind the missing frames play
//! as silence and are counted, never waited for. Paused, it plays nothing and keeps its place.

use crate::block::Block;
use crate::graph::Node;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::Arc;

/// What both ends see.
pub struct FeedState {
    pub paused: AtomicBool,
    /// Each track's gain, as `f32` bits (1.0 plays it as it is, 0.0 mutes it).
    gains: Box<[AtomicU32]>,
    /// Frames played so far.
    pub played: AtomicU64,
    /// Frames that should have played but weren't read yet.
    pub starved_frames: AtomicU64,
    /// The worker has written its last frame: running dry is the end, not a hiccup.
    pub finished: AtomicBool,
}

impl FeedState {
    pub fn set_gain(&self, track: usize, gain: f32) {
        if let Some(slot) = self.gains.get(track) {
            slot.store(gain.to_bits(), Ordering::Relaxed);
        }
    }

    pub fn gain(&self, track: usize) -> f32 {
        self.gains
            .get(track)
            .map_or(0.0, |slot| f32::from_bits(slot.load(Ordering::Relaxed)))
    }
}

/// The audio-thread end: a graph node.
pub struct Feed {
    outputs: Box<[usize]>,
    ring: rtrb::Consumer<f32>,
    state: Arc<FeedState>,
}

/// The worker end.
pub struct FeedWriter {
    ring: rtrb::Producer<f32>,
    pub tracks: usize,
    pub state: Arc<FeedState>,
}

impl Feed {
    /// Plays track `i` into output `outputs[i]`, through a ring of `capacity_frames`.
    pub fn new(outputs: Vec<usize>, capacity_frames: usize) -> (Feed, FeedWriter) {
        let tracks = outputs.len();
        let (writer, reader) = rtrb::RingBuffer::new(capacity_frames.max(1) * tracks.max(1));
        let state = Arc::new(FeedState {
            paused: AtomicBool::new(false),
            gains: (0..tracks)
                .map(|_| AtomicU32::new(1f32.to_bits()))
                .collect(),
            played: AtomicU64::new(0),
            starved_frames: AtomicU64::new(0),
            finished: AtomicBool::new(false),
        });
        (
            Feed {
                outputs: outputs.into_boxed_slice(),
                ring: reader,
                state: state.clone(),
            },
            FeedWriter {
                ring: writer,
                tracks,
                state,
            },
        )
    }
}

impl Node for Feed {
    fn process(&mut self, block: &mut Block) {
        let width = self.outputs.len();
        if width == 0 || self.state.paused.load(Ordering::Relaxed) {
            return;
        }
        let waiting = self.ring.slots() / width;
        let frames = waiting.min(block.frames);
        if frames < block.frames && !self.state.finished.load(Ordering::Relaxed) {
            self.state
                .starved_frames
                .fetch_add((block.frames - frames) as u64, Ordering::Relaxed);
        }
        if frames == 0 {
            return;
        }
        let Ok(chunk) = self.ring.read_chunk(frames * width) else {
            return;
        };
        let (a, b) = chunk.as_slices();
        for (i, sample) in a.iter().chain(b.iter()).enumerate() {
            let (frame, track) = (i / width, i % width);
            if let Some(out) = block.output.get_mut(self.outputs[track]) {
                out[frame] += sample * self.state.gain(track);
            }
        }
        chunk.commit_all();
        self.state
            .played
            .fetch_add(frames as u64, Ordering::Relaxed);
    }
}

impl FeedWriter {
    /// Room for this many whole frames.
    pub fn free_frames(&self) -> usize {
        self.ring.slots() / self.tracks.max(1)
    }

    /// Writes whole interleaved frames (as many as fit), returning how many.
    pub fn write(&mut self, samples: &[f32]) -> usize {
        let width = self.tracks.max(1);
        let frames = (samples.len() / width).min(self.free_frames());
        let Ok(mut chunk) = self.ring.write_chunk(frames * width) else {
            return 0;
        };
        let (a, b) = chunk.as_mut_slices();
        let split = a.len();
        a.copy_from_slice(&samples[..split]);
        b.copy_from_slice(&samples[split..frames * width]);
        chunk.commit_all();
        frames
    }

    /// Frames written and not played yet.
    pub fn queued_frames(&self) -> usize {
        (self.ring.buffer().capacity() - self.ring.slots()) / self.tracks.max(1)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(feed: &mut Feed, frames: usize, outputs: usize) -> Vec<Vec<f32>> {
        let input: [&[f32]; 0] = [];
        let mut buffers = vec![vec![0.0f32; frames]; outputs];
        let mut outs: Vec<&mut [f32]> = buffers.iter_mut().map(|b| b.as_mut_slice()).collect();
        let mut block = Block {
            input: &input,
            output: &mut outs,
            frames,
            sample_rate: 48_000,
            position: 0,
        };
        feed.process(&mut block);
        buffers
    }

    #[test]
    fn plays_each_track_into_its_output_with_its_gain() {
        let (mut feed, mut writer) = Feed::new(vec![2, 0], 16);
        assert_eq!(writer.write(&[0.5, 0.25, 0.5, 0.25]), 2);
        writer.state.set_gain(1, 0.0);
        let out = run(&mut feed, 4, 3);
        assert_eq!(out[2], vec![0.5, 0.5, 0.0, 0.0]);
        assert_eq!(out[0], vec![0.0; 4]);
        assert_eq!(writer.state.played.load(Ordering::Relaxed), 2);
        assert_eq!(writer.state.starved_frames.load(Ordering::Relaxed), 2);
    }

    #[test]
    fn paused_it_keeps_its_place() {
        let (mut feed, mut writer) = Feed::new(vec![0], 16);
        writer.write(&[0.5, 0.25]);
        writer.state.paused.store(true, Ordering::Relaxed);
        assert_eq!(run(&mut feed, 2, 1)[0], vec![0.0, 0.0]);
        writer.state.paused.store(false, Ordering::Relaxed);
        assert_eq!(run(&mut feed, 2, 1)[0], vec![0.5, 0.25]);
    }
}
