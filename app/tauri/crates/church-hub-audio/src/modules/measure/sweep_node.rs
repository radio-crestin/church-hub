//! The sweep and the mic in one graph node, so both start on the same block: the recording's first frame is the
//! stimulus's first frame, as room-acoustics' deconvolution expects, and what comes later is the real arrival
//! (the sound card's latency plus the way through the air).

use audio_io::{Block, Feed, Node, Tap};

pub struct SweepNode {
    pub tap: Tap,
    pub feed: Feed,
}

impl Node for SweepNode {
    fn process(&mut self, block: &mut Block) {
        self.tap.process(block);
        self.feed.process(block);
    }
}
