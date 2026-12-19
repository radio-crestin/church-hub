//! Taps: copies of some input channels, every block, for a reader off the audio thread (the broadcast, a
//! monitor stream). A reader that falls behind loses whole blocks, counted; the audio thread never waits.

use super::planar::Planar;
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

/// What a tap's reader and the control side share.
pub struct TapShared {
    /// Device inputs copied, 0-based, in order: the reader gets them interleaved.
    pub channels: Box<[usize]>,
    /// Blocks dropped because the reader fell behind.
    pub overruns: AtomicU64,
    pub sample_rate: AtomicU32,
    /// The reader's end of the newest ring, waiting to be taken (a restart makes a new one).
    reader: Mutex<Option<rtrb::Consumer<f32>>>,
}

impl TapShared {
    pub fn new(channels: Box<[usize]>) -> Self {
        Self { channels, overruns: AtomicU64::new(0), sample_rate: AtomicU32::new(0), reader: Mutex::new(None) }
    }

    /// The ring to read from, when the engine (re)started since the last call.
    pub fn take_reader(&self) -> Option<rtrb::Consumer<f32>> {
        self.reader.lock().ok()?.take()
    }

    /// A tap for a running engine at `sample_rate`: the reader's end waits here, the writer's
    /// goes to the audio thread. Holds `seconds` of audio.
    pub fn install(self: &Arc<Self>, key: u64, sample_rate: u32, seconds: f32) -> Box<Tap> {
        let capacity = ((sample_rate as f32 * seconds) as usize).max(1024) * self.channels.len().max(1);
        let (producer, consumer) = rtrb::RingBuffer::new(capacity);
        self.sample_rate.store(sample_rate, Ordering::Relaxed);
        if let Ok(mut reader) = self.reader.lock() {
            *reader = Some(consumer);
        }
        Box::new(Tap { key, producer, shared: self.clone() })
    }
}

/// Copies some input channels, every block, to a reader off the audio thread (the monitor
/// stream). A reader that falls behind loses whole blocks, counted; the audio thread never waits.
pub struct Tap {
    pub(super) key: u64,
    producer: rtrb::Producer<f32>,
    pub(super) shared: Arc<TapShared>,
}

impl Tap {
    pub(super) fn write(&mut self, input: &Planar, frames: usize) {
        let channels = &self.shared.channels;
        let n = frames * channels.len();
        match self.producer.write_chunk_uninit(n) {
            Ok(chunk) => {
                let stride = input.stride;
                let data = &input.data;
                chunk.fill_from_iter((0..frames).flat_map(|i| channels.iter().map(move |&c| data[c * stride + i])));
            }
            Err(_) => {
                self.shared.overruns.fetch_add(1, Ordering::Relaxed);
            }
        }
    }
}
