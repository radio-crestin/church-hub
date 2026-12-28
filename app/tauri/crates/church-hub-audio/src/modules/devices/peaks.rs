//! A card's loudest sample per input since the last look, noted on its audio thread.

use audio_io::{Block, Node};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Arc;

/// f32 bits, one per input: a positive float's bits grow with it, so the highest wins as an integer.
#[derive(Clone)]
pub struct Peaks(Arc<[AtomicU32]>);

pub struct PeaksNode(Peaks);

impl PeaksNode {
    pub fn new(inputs: usize) -> (Self, Peaks) {
        let peaks = Peaks((0..inputs).map(|_| AtomicU32::new(0)).collect());
        (Self(peaks.clone()), peaks)
    }
}

impl Node for PeaksNode {
    fn process(&mut self, block: &mut Block) {
        for (peak, input) in self.0 .0.iter().zip(block.input) {
            let loudest = input.iter().fold(0.0f32, |m, x| m.max(x.abs()));
            peak.fetch_max(loudest.to_bits(), Ordering::Relaxed);
        }
    }
}

impl Peaks {
    /// Each input's peak in dBFS since the last call, −120 at the lowest.
    pub fn take_db(&self) -> Vec<f32> {
        self.0
            .iter()
            .map(|peak| {
                let peak = f32::from_bits(peak.swap(0, Ordering::Relaxed));
                (20.0 * peak.max(1e-6).log10() * 10.0).round() / 10.0
            })
            .collect()
    }
}
