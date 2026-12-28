//! Probes: listen to any stage of the mix. A probe copies one point every block into a lock-free ring; its reader
//! records it, or the monitor streams it, so a person hears exactly what an agent measures. A reader that falls
//! behind loses whole blocks, counted; the mix never waits for it.

use super::super::node::{Node, ProbePoint};
use super::super::run::mix_thread::BLOCK;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

/// Whoever records or listens to a part of the mix, all together.
pub const MAX_PROBES: usize = 64;

/// A probe goes from one graph to the next within a block that both mix.
#[derive(PartialEq)]
enum Turn {
    Stays,
    /// The graph it is on mixes its last block: kept in `before`, not sent.
    Leaves,
    /// The new graph's first block, which the kept one fades into.
    Arrives,
}

/// Frame `i` of `frames` that go over from one sound to another.
pub fn blend(before: f32, now: f32, i: usize, frames: usize) -> f32 {
    before + (now - before) * (i as f32 + 0.5) / frames as f32
}

/// The mix side of a probe.
pub struct Probe {
    pub key: u64,
    pub point: ProbePoint,
    producer: rtrb::Producer<f32>,
    overruns: Arc<AtomicU64>,
    turn: Turn,
    /// Interleaved.
    before: Vec<f32>,
}

/// The reader's side: interleaved frames of `channels`.
pub struct ProbeReader {
    pub channels: usize,
    consumer: rtrb::Consumer<f32>,
    overruns: Arc<AtomicU64>,
}

impl Probe {
    /// A probe holding `seconds` of audio for its reader.
    pub fn new(
        key: u64,
        point: ProbePoint,
        sample_rate: u32,
        seconds: f32,
    ) -> (Box<Probe>, ProbeReader) {
        let channels = point.channels();
        let capacity = ((sample_rate as f32 * seconds) as usize).max(4096) * channels;
        let (producer, consumer) = rtrb::RingBuffer::new(capacity);
        let overruns = Arc::new(AtomicU64::new(0));
        (
            Box::new(Probe {
                key,
                point,
                producer,
                overruns: overruns.clone(),
                turn: Turn::Stays,
                before: vec![0.0; BLOCK * channels],
            }),
            ProbeReader {
                channels,
                consumer,
                overruns,
            },
        )
    }

    /// The graph it is on mixes its last block next.
    pub fn leave(&mut self) {
        self.turn = Turn::Leaves;
    }

    /// The new graph has its point, at `node` there.
    pub fn arrive(&mut self, node: Node) {
        self.point.node = node;
        self.turn = Turn::Arrives;
    }

    /// The new graph hasn't its point: the last block fades out.
    pub fn end(&mut self, frames: usize) {
        self.turn = Turn::Arrives;
        self.write(frames, |_, _| 0.0);
    }

    /// Takes `frames` frames, `at(frame, channel)`. Allocation-free.
    pub fn write(&mut self, frames: usize, at: impl Fn(usize, usize) -> f32) {
        let channels = self.point.channels();
        if self.turn == Turn::Leaves {
            for (n, x) in self.before[..frames * channels].iter_mut().enumerate() {
                *x = at(n / channels, n % channels);
            }
            return;
        }
        let arrives = std::mem::replace(&mut self.turn, Turn::Stays) == Turn::Arrives;
        let before = &self.before;
        match self.producer.write_chunk_uninit(frames * channels) {
            Ok(chunk) => {
                chunk.fill_from_iter((0..frames * channels).map(|n| {
                    let (i, now) = (n / channels, at(n / channels, n % channels));
                    if arrives {
                        blend(before[n], now, i, frames)
                    } else {
                        now
                    }
                }));
            }
            Err(_) => {
                self.overruns.fetch_add(1, Ordering::Relaxed);
            }
        }
    }
}

impl ProbeReader {
    /// Whatever has arrived, appended to `out` (interleaved).
    pub fn drain(&mut self, out: &mut Vec<f32>) {
        let n = self.consumer.slots();
        if let Ok(chunk) = self.consumer.read_chunk(n) {
            let (a, b) = chunk.as_slices();
            out.extend_from_slice(a);
            out.extend_from_slice(b);
            chunk.commit_all();
        }
    }

    /// The probe is gone (the mix ended, or the part it was on), and all it gave was read.
    pub fn ended(&self) -> bool {
        self.consumer.is_abandoned() && self.consumer.is_empty()
    }

    /// Blocks the reader lost by falling behind.
    pub fn overruns(&self) -> u64 {
        self.overruns.load(Ordering::Relaxed)
    }
}

/// Feeds every probe on `point` planar `data` (runs of `stride`). Allocation-free.
#[inline]
pub fn feed(
    probes: &mut [Box<Probe>],
    point: ProbePoint,
    data: &[f32],
    stride: usize,
    frames: usize,
) {
    let last = data.len() / stride.max(1) - 1;
    feed_with(probes, point, frames, |i, c| data[c.min(last) * stride + i]);
}

/// Feeds every probe on `point` what `at(frame, channel)` says; nothing is worked out when there is none.
#[inline]
pub fn feed_with(
    probes: &mut [Box<Probe>],
    point: ProbePoint,
    frames: usize,
    at: impl Fn(usize, usize) -> f32,
) {
    for probe in probes.iter_mut().filter(|p| p.point == point) {
        probe.write(frames, &at);
    }
}
