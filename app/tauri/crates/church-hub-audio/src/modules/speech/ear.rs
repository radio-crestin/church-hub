//! What the microphone hears, as the translation engines take it: 16 kHz, mono, 16-bit, in pieces of 40 ms.

use crate::modules::sinc_resampler::SincResampler;
use audio_io::TapReader;

pub const HEARD_RATE: u32 = 16_000;
pub const PIECE_FRAMES: usize = HEARD_RATE as usize / 25;

pub struct Ear {
    /// The microphone on both of the resampler's sides.
    tap: TapReader,
    resampler: SincResampler,
    card: Vec<f32>,
    heard: Vec<f32>,
}

impl Ear {
    pub fn new(tap: TapReader, card_rate: u32) -> Self {
        Self {
            tap,
            resampler: SincResampler::new(card_rate.into(), HEARD_RATE.into()),
            card: Vec::new(),
            heard: Vec::new(),
        }
    }

    /// The next whole piece (little-endian samples), if the card has given that much.
    pub fn piece(&mut self) -> Option<Vec<u8>> {
        self.card.clear();
        self.tap.read_into(&mut self.card);
        self.resampler.push(&self.card, 1.0, &mut self.heard);
        if self.heard.len() < 2 * PIECE_FRAMES {
            return None;
        }
        Some(
            self.heard
                .drain(..2 * PIECE_FRAMES)
                .step_by(2)
                .flat_map(|s| ((s.clamp(-1.0, 1.0) * 32_767.0) as i16).to_le_bytes())
                .collect(),
        )
    }
}
