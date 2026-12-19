//! What the control side tells the mix thread, drained between blocks; and what the mix thread hands back to be
//! freed off its own thread.

use super::super::config::StripParams;
use super::super::graph::probe::Probe;
use super::super::graph::Graph;
use super::super::node::Node;
use super::super::offline::playback::Playback;

pub enum Command {
    /// A new graph takes over between two blocks (a structural change); the old one comes back as garbage.
    Swap(Box<Graph>),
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
    #[allow(dead_code)] // sent by the output (next commit)
    Output(Option<rtrb::Producer<f32>>),
}

/// Held only so they're dropped here, off the mix thread.
#[allow(dead_code)]
pub enum Garbage {
    Graph(Box<Graph>),
    Probe(Box<Probe>),
    Playback(Box<Playback>),
    Output(rtrb::Producer<f32>),
}
