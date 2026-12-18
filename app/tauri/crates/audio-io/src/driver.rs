//! The part every stream shares: its planar buffers, the callback, the stream position and the load measurement.
//! Hosts hand it interleaved samples (or none, for the null device) and it calls the callback in blocks of at most
//! `MAX_BLOCK_FRAMES`.

use crate::block::{Block, MAX_CHANNELS};
use crate::denormals::flush_to_zero;
use crate::planar::Planar;
use crate::stats::StreamStats;
use crate::stream::Callback;
use cpal::{FromSample, SizedSample};
use std::sync::Arc;
use std::time::Instant;

/// Host callbacks bigger than this are split (cpal may hand over more than the buffer size asked for).
pub(crate) const MAX_BLOCK_FRAMES: usize = 8192;

pub(crate) struct Driver {
    pub input: Planar,
    pub output: Planar,
    callback: Callback,
    sample_rate: u32,
    position: u64,
    /// Seconds per frame, in nanoseconds (the load's denominator).
    nanos_per_frame: f32,
    pub stats: Arc<StreamStats>,
}

impl Driver {
    pub fn new(
        in_channels: usize,
        out_channels: usize,
        sample_rate: u32,
        callback: Callback,
        stats: Arc<StreamStats>,
    ) -> Self {
        Self {
            input: Planar::new(in_channels, MAX_BLOCK_FRAMES),
            output: Planar::new(out_channels, MAX_BLOCK_FRAMES),
            callback,
            sample_rate,
            position: 0,
            nanos_per_frame: 1e9 / sample_rate.max(1) as f32,
            stats,
        }
    }

    /// Runs the callback on `frames` (≤ MAX_BLOCK_FRAMES) of the input already in place; the output starts silent.
    pub fn process(&mut self, frames: usize) {
        self.output.clear(frames);
        let input = &self.input;
        let mut ins: [&[f32]; MAX_CHANNELS] = [&[]; MAX_CHANNELS];
        for (c, slot) in ins.iter_mut().take(input.channels).enumerate() {
            *slot = input.channel(c, frames);
        }
        let out_channels = self.output.channels;
        let mut outs: [&mut [f32]; MAX_CHANNELS] =
            std::array::from_fn(|_| -> &mut [f32] { &mut [] });
        for (slot, chunk) in outs
            .iter_mut()
            .zip(self.output.chunks_mut())
            .take(out_channels)
        {
            *slot = &mut chunk[..frames];
        }
        let mut block = Block {
            input: &ins[..input.channels],
            output: &mut outs[..out_channels],
            frames,
            sample_rate: self.sample_rate,
            position: self.position,
        };
        (self.callback)(&mut block);
        self.position += frames as u64;
    }

    /// One host callback of input only: `data` interleaved with `stride` channels.
    pub fn run_input<T: SizedSample>(&mut self, data: &[T], stride: usize)
    where
        f32: FromSample<T>,
    {
        flush_to_zero();
        let started = Instant::now();
        let total = data.len() / stride.max(1);
        let mut done = 0;
        while done < total {
            let frames = (total - done).min(MAX_BLOCK_FRAMES);
            self.input
                .deinterleave(&data[done * stride..], stride, frames);
            self.process(frames);
            done += frames;
        }
        self.finish(total, started);
    }

    /// One host callback of output only (no input, or none wanted): `data` interleaved with `stride` channels.
    pub fn run_output<T: SizedSample + FromSample<f32>>(&mut self, data: &mut [T], stride: usize) {
        flush_to_zero();
        let started = Instant::now();
        let total = data.len() / stride.max(1);
        let mut done = 0;
        while done < total {
            let frames = (total - done).min(MAX_BLOCK_FRAMES);
            self.process(frames);
            self.output
                .interleave(&mut data[done * stride..], stride, frames);
            done += frames;
        }
        self.finish(total, started);
    }

    /// Records the callback's frames and load.
    pub fn finish(&self, frames: usize, started: Instant) {
        let load =
            started.elapsed().as_nanos() as f32 / (self.nanos_per_frame * frames.max(1) as f32);
        self.stats.record(frames, load);
    }
}
