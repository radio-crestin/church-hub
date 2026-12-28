//! The sweep and the mic in one graph node, so both start on the same block: the recording's first frame is the
//! stimulus's first frame, as room-acoustics' deconvolution expects, and what comes later is the real arrival
//! (the sound card's latency plus the way through the air).
//!
//! `apart`: the same on two streams of one card, whose blocks come each in its turn. The sweep waits for the mic's
//! first block, so the recording starts up to a block of the card before the stimulus, never after it: that is so much
//! latency more.

use audio_io::{Block, Feed, Node, Tap};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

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

/// The mic alone: it tells the sweep that it listens.
pub struct MicNode {
    tap: Tap,
    listens: Arc<AtomicBool>,
}

/// The sweep alone.
pub struct PlayNode {
    feed: Feed,
    mic_listens: Arc<AtomicBool>,
}

pub fn apart(tap: Tap, feed: Feed) -> (MicNode, PlayNode) {
    let listens = Arc::new(AtomicBool::new(false));
    let mic_listens = listens.clone();
    (MicNode { tap, listens }, PlayNode { feed, mic_listens })
}

impl Node for MicNode {
    fn process(&mut self, block: &mut Block) {
        self.tap.process(block);
        self.listens.store(true, Ordering::Release);
    }
}

impl Node for PlayNode {
    fn process(&mut self, block: &mut Block) {
        if self.mic_listens.load(Ordering::Acquire) {
            self.feed.process(block);
        }
    }
}
