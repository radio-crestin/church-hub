//! The output thread's end of the feed: 10 ms blocks go in, and it never waits for who reads them. OBS gets
//! uncompressed sound a fixed time behind (`wav`), Church Hub's relay gets SRT made by ffmpeg (`srt`).

use super::srt::SrtFeed;
use super::wav::WavFeed;

pub enum Feed {
    Wav(WavFeed),
    Srt(SrtFeed),
}

impl Feed {
    pub fn push(&mut self, block: &[f32]) {
        match self {
            Feed::Wav(feed) => feed.push(block),
            Feed::Srt(feed) => feed.push(block),
        }
    }
}
