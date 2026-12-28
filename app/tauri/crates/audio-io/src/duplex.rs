//! cpal streams on one device: input only, output only, or full duplex, where an input stream and an output stream
//! on the same device and clock are bridged by a lock-free ring. In duplex the output callback drives: it takes a
//! block of input from the ring, runs the callback and writes the result, so input to output adds the ring's cushion
//! and nothing else.

use crate::block::MAX_BLOCK_FRAMES;
use crate::driver::Driver;
use crate::stats::StreamStats;
use cpal::traits::DeviceTrait;
use cpal::{FromSample, Sample, SampleFormat, SizedSample, I24};
use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::Instant;

/// The most blocks of input the duplex bridge holds in hand after underruns.
pub(crate) const MAX_CUSHION_BLOCKS: usize = 4;

/// Reports the host's errors through the stats: the device went away, the stream must be rebuilt, or an xrun.
fn error_handler(stats: Arc<StreamStats>) -> impl FnMut(cpal::Error) + Send + 'static {
    move |error| match error.kind() {
        cpal::ErrorKind::Xrun => {
            stats.xruns.fetch_add(1, Ordering::Relaxed);
        }
        cpal::ErrorKind::DeviceNotAvailable => stats.gone.store(true, Ordering::Relaxed),
        cpal::ErrorKind::DeviceChanged | cpal::ErrorKind::RealtimeDenied => {}
        _ => {
            log::error!("stream error: {error}");
            stats.invalidated.store(true, Ordering::Relaxed);
        }
    }
}

/// Nothing more is taken from a card that went: until the stream is closed, it may be another microphone's sound.
fn is_gone(stats: &StreamStats) -> bool {
    stats.gone.load(Ordering::Relaxed)
}

/// A host's timestamp gap in frames at `rate`.
fn frames_of(gap: std::time::Duration, rate: u32) -> u32 {
    (gap.as_secs_f64() * rate as f64)
        .round()
        .min(u32::MAX as f64 - 1.0) as u32
}

/// Keeps what the host says the input latency is (capture to callback).
fn note_input_latency(stats: &StreamStats, info: &cpal::InputCallbackInfo, rate: u32) {
    let at = info.timestamp();
    stats.host_input_frames.store(
        frames_of(at.callback.duration_since(at.capture), rate),
        Ordering::Relaxed,
    );
}

/// Keeps what the host says the output latency is (callback to playback).
fn note_output_latency(stats: &StreamStats, info: &cpal::OutputCallbackInfo, rate: u32) {
    let at = info.timestamp();
    stats.host_output_frames.store(
        frames_of(at.playback.duration_since(at.callback), rate),
        Ordering::Relaxed,
    );
}

/// Runs `$build::<T>(...)` for the stream's sample format.
macro_rules! by_format {
    ($format:expr, $build:ident, $($arg:expr),*) => {
        match $format {
            SampleFormat::F32 => $build::<f32>($($arg),*),
            SampleFormat::I32 => $build::<i32>($($arg),*),
            SampleFormat::I24 => $build::<I24>($($arg),*),
            SampleFormat::I16 => $build::<i16>($($arg),*),
            other => Err(format!("Unsupported sample format {other}")),
        }
    };
}

/// An input-only stream: its callback drives the driver.
pub(crate) fn build_input_only(
    device: &cpal::Device,
    config: cpal::StreamConfig,
    format: SampleFormat,
    driver: Driver,
) -> Result<cpal::Stream, String> {
    fn build<T: SizedSample>(
        device: &cpal::Device,
        config: cpal::StreamConfig,
        mut driver: Driver,
    ) -> Result<cpal::Stream, String>
    where
        f32: FromSample<T>,
    {
        let stride = config.channels as usize;
        let rate = config.sample_rate;
        let stats = driver.stats.clone();
        device
            .build_input_stream::<T, _, _>(
                config,
                move |data: &[T], info| {
                    if is_gone(&driver.stats) {
                        return;
                    }
                    note_input_latency(&driver.stats, info, rate);
                    driver.run_input(data, stride)
                },
                error_handler(stats),
                None,
            )
            .map_err(|e| e.to_string())
    }
    by_format!(format, build, device, config, driver)
}

/// An output-only stream: its callback drives the driver (no input).
pub(crate) fn build_output_only(
    device: &cpal::Device,
    config: cpal::StreamConfig,
    format: SampleFormat,
    driver: Driver,
) -> Result<cpal::Stream, String> {
    fn build<T: SizedSample + FromSample<f32>>(
        device: &cpal::Device,
        config: cpal::StreamConfig,
        mut driver: Driver,
    ) -> Result<cpal::Stream, String> {
        let stride = config.channels as usize;
        let rate = config.sample_rate;
        let stats = driver.stats.clone();
        device
            .build_output_stream::<T, _, _>(
                config,
                move |data: &mut [T], info| {
                    note_output_latency(&driver.stats, info, rate);
                    driver.run_output(data, stride)
                },
                error_handler(stats),
                None,
            )
            .map_err(|e| e.to_string())
    }
    by_format!(format, build, device, config, driver)
}

/// The input half of a duplex stream: converts to f32 and pushes interleaved frames into the ring.
pub(crate) fn build_ring_input(
    device: &cpal::Device,
    config: cpal::StreamConfig,
    format: SampleFormat,
    producer: rtrb::Producer<f32>,
    stats: Arc<StreamStats>,
) -> Result<cpal::Stream, String> {
    fn build<T: SizedSample>(
        device: &cpal::Device,
        config: cpal::StreamConfig,
        mut producer: rtrb::Producer<f32>,
        stats: Arc<StreamStats>,
    ) -> Result<cpal::Stream, String>
    where
        f32: FromSample<T>,
    {
        let callback_stats = stats.clone();
        let rate = config.sample_rate;
        device
            .build_input_stream::<T, _, _>(
                config,
                move |data: &[T], info| {
                    if is_gone(&callback_stats) {
                        return;
                    }
                    note_input_latency(&callback_stats, info, rate);
                    let room = producer.slots().min(data.len());
                    if room < data.len() {
                        callback_stats.overruns.fetch_add(1, Ordering::Relaxed);
                    }
                    if let Ok(mut chunk) = producer.write_chunk(room) {
                        let (a, b) = chunk.as_mut_slices();
                        for (d, s) in a.iter_mut().chain(b.iter_mut()).zip(data) {
                            *d = f32::from_sample(*s);
                        }
                        chunk.commit_all();
                    }
                },
                error_handler(stats),
                None,
            )
            .map_err(|e| e.to_string())
    }
    by_format!(format, build, device, config, producer, stats)
}

/// The output half of a duplex stream, running the bridge.
pub(crate) fn build_bridge_output(
    device: &cpal::Device,
    config: cpal::StreamConfig,
    format: SampleFormat,
    bridge: Bridge,
) -> Result<cpal::Stream, String> {
    fn build<T: SizedSample + FromSample<f32>>(
        device: &cpal::Device,
        config: cpal::StreamConfig,
        mut bridge: Bridge,
    ) -> Result<cpal::Stream, String> {
        let stats = bridge.driver.stats.clone();
        let rate = config.sample_rate;
        device
            .build_output_stream::<T, _, _>(
                config,
                move |data: &mut [T], info| {
                    note_output_latency(&bridge.driver.stats, info, rate);
                    bridge.render(data)
                },
                error_handler(stats),
                None,
            )
            .map_err(|e| e.to_string())
    }
    by_format!(format, build, device, config, bridge)
}

/// The duplex output callback's state: the driver, the input ring and its cushion.
pub(crate) struct Bridge {
    pub driver: Driver,
    pub ring: rtrb::Consumer<f32>,
    /// Interleaved input taken from the ring for one block.
    pub scratch: Box<[f32]>,
    pub in_stride: usize,
    pub out_stride: usize,
    pub cushion: usize,
    pub block: usize,
    pub primed: bool,
    /// Frames until the streams have settled: the input may start ahead and be trimmed once, or the output a block
    /// early; that isn't counted as a dropout.
    pub settling: usize,
}

impl Bridge {
    pub fn new(
        driver: Driver,
        ring: rtrb::Consumer<f32>,
        in_stride: usize,
        out_stride: usize,
        block: usize,
        cushion_blocks: usize,
        sample_rate: u32,
    ) -> Self {
        driver
            .stats
            .cushion_frames
            .store((cushion_blocks * block) as u32, Ordering::Relaxed);
        Self {
            driver,
            ring,
            scratch: vec![0.0; MAX_BLOCK_FRAMES * in_stride].into_boxed_slice(),
            in_stride,
            out_stride,
            cushion: cushion_blocks * block,
            block,
            primed: false,
            settling: sample_rate as usize / 2,
        }
    }

    /// Fills the driver's input with `frames` from the ring, or silence when they haven't arrived.
    fn take_input(&mut self, frames: usize) {
        let needed = frames * self.in_stride;
        let cushion = self.cushion * self.in_stride;
        let available = self.ring.slots();
        if !self.primed && available >= needed + cushion {
            self.primed = true;
        }
        // More than the cushion plus a block waiting: the input ran ahead; drop the excess.
        let excess = available.saturating_sub(needed + cushion + needed);
        if self.primed && excess > 0 {
            let drop = excess - excess % self.in_stride.max(1);
            if let Ok(chunk) = self.ring.read_chunk(drop) {
                chunk.commit_all();
                if self.settling == 0 {
                    self.driver.stats.overruns.fetch_add(1, Ordering::Relaxed);
                }
            }
        }
        if self.primed && self.ring.slots() >= needed {
            if let Ok(chunk) = self.ring.read_chunk(needed) {
                let (a, b) = chunk.as_slices();
                self.scratch[..a.len()].copy_from_slice(a);
                self.scratch[a.len()..needed].copy_from_slice(b);
                chunk.commit_all();
                self.driver
                    .input
                    .deinterleave(&self.scratch[..needed], self.in_stride, frames);
                return;
            }
        }
        if self.primed && self.settling > 0 {
            self.primed = false;
        } else if self.primed {
            self.primed = false;
            self.driver.stats.underruns.fetch_add(1, Ordering::Relaxed);
            self.cushion = (self.cushion + self.block).min(self.block * MAX_CUSHION_BLOCKS);
            self.driver
                .stats
                .cushion_frames
                .store(self.cushion as u32, Ordering::Relaxed);
        }
        self.driver.input.clear(frames);
    }

    /// One output callback: input from the ring, the callback, interleaved out.
    pub fn render<T: SizedSample + FromSample<f32>>(&mut self, data: &mut [T]) {
        crate::denormals::flush_to_zero();
        let started = Instant::now();
        let total = data.len() / self.out_stride.max(1);
        let mut done = 0;
        while done < total {
            let frames = (total - done).min(MAX_BLOCK_FRAMES);
            self.take_input(frames);
            self.settling = self.settling.saturating_sub(frames);
            self.driver.process(frames);
            self.driver.output.interleave(
                &mut data[done * self.out_stride..],
                self.out_stride,
                frames,
            );
            done += frames;
        }
        self.driver.finish(total, started);
    }
}
