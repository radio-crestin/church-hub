//! What the translation engines say (24 kHz, mono), played on the card's first two outputs.

use crate::modules::sinc_resampler::SincResampler;
use audio_io::FeedWriter;

pub const SAID_RATE: u32 = 24_000;

pub struct Voice {
    feed: FeedWriter,
    resampler: SincResampler,
    /// Said, and more than the card's ring holds: the engines speak faster than one hears.
    waiting: Vec<f32>,
}

impl Voice {
    pub fn new(feed: FeedWriter, card_rate: u32) -> Self {
        Self {
            feed,
            resampler: SincResampler::new(SAID_RATE.into(), card_rate.into()),
            waiting: Vec::new(),
        }
    }

    pub fn say(&mut self, said: &[i16]) {
        let both: Vec<f32> = said
            .iter()
            .flat_map(|s| [f32::from(*s) / 32_768.0; 2])
            .collect();
        self.resampler.push(&both, 1.0, &mut self.waiting);
    }

    /// Hands the card as much as it takes.
    pub fn play(&mut self) {
        let frames = self.feed.write(&self.waiting);
        self.waiting.drain(..2 * frames);
    }
}
