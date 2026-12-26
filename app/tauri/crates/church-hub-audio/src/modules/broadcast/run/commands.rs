//! What the control side tells the mix thread, drained between blocks; and what the mix thread hands back to be
//! freed off its own thread.

use super::super::config::StripParams;
use super::super::graph::probe::Probe;
use super::super::graph::Graph;
use super::super::layout::Layout;
use super::super::node::Node;
use super::super::offline::playback::Playback;
use super::super::output::mix_queue::MixBlock;
use super::listen::Listen;
use audio_io::{ClockedReader, PulseReader};

pub enum Command {
    /// A new graph takes over between two blocks (a structural change), on frames laid out for it; the old one comes
    /// back as garbage.
    Swap(Box<Graph>, Layout),
    /// An extra card, by key: what reads it, or none once no graph takes it any more.
    Card(u64, Option<Box<ClockedReader>>),
    /// The master card's clock, which the extra cards are read by.
    Clock(Option<PulseReader>),
    /// Where the detection hears its microphones, or nobody listens.
    Listen(Option<Box<Listen>>),
    Strip(usize, StripParams),
    BusFader(Node, f32),
    /// A channel opens or closes (console follow, follow mode, profile).
    Open(usize, bool),
    Solo(Node, bool),
    SoloClear,
    SoloAfl(bool),
    AddProbe(Box<Probe>),
    RemoveProbe(u64),
    /// A recording plays into the mix in place of some channels' inputs.
    Play(Box<Playback>),
    PlayStop,
    /// Where the finished blocks go (the output thread's queue), or nowhere.
    Output(Option<rtrb::Producer<MixBlock>>),
}

/// Held only so they're dropped here, off the mix thread.
#[allow(dead_code)]
pub enum Garbage {
    Graph(Box<Graph>),
    Card(Box<ClockedReader>),
    Clock(PulseReader),
    Listen(Box<Listen>),
    Probe(Box<Probe>),
    Playback(Box<Playback>),
    Output(rtrb::Producer<MixBlock>),
}
