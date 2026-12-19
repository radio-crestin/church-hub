//! Probes: listen to any stage of the mix. A probe copies one point every block into a lock-free ring; its reader
//! records it, or the monitor streams it, so a person hears exactly what an agent measures. A reader that falls
//! behind loses whole blocks, counted; the mix never waits for it.

use super::super::node::ProbePoint;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

pub const MAX_PROBES: usize = 8;

/// The mix side of a probe.
pub struct Probe {
    pub key: u64,
    pub point: ProbePoint,
    producer: rtrb::Producer<f32>,
    overruns: Arc<AtomicU64>,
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
            }),
            ProbeReader {
                channels,
                consumer,
                overruns,
            },
        )
    }

    /// Copies `frames` of planar `data` (`channels` runs of `stride`), interleaved. Allocation-free.
    pub fn write(&mut self, data: &[f32], stride: usize, frames: usize) {
        let channels = self.point.channels();
        let source_channels = data.len() / stride.max(1);
        match self.producer.write_chunk_uninit(frames * channels) {
            Ok(chunk) => {
                chunk.fill_from_iter((0..frames).flat_map(|i| {
                    (0..channels).map(move |c| data[c.min(source_channels - 1) * stride + i])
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

    /// Blocks the reader lost by falling behind.
    pub fn overruns(&self) -> u64 {
        self.overruns.load(Ordering::Relaxed)
    }
}

/// Feeds every probe on `point`. Allocation-free.
#[inline]
pub fn feed(
    probes: &mut [Box<Probe>],
    point: ProbePoint,
    data: &[f32],
    stride: usize,
    frames: usize,
) {
    for probe in probes.iter_mut() {
        if probe.point == point {
            probe.write(data, stride, frames);
        }
    }
}
