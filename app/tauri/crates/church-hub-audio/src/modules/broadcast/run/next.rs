//! A graph built for a changed setup, ready to take over from the one that runs. All it needs for that was made with
//! it, off the mix thread; afterwards it holds what it replaced, to be freed off that thread too.

use super::super::graph::Graph;
use super::super::layout::Layout;
use super::inputs::{Frames, Inputs};
use super::mix_thread::BLOCK;

/// Blocks a new graph hears besides those its latency takes, so its filters have settled.
const SETTLE: usize = 2;

pub struct Next {
    graph: Box<Graph>,
    frames: Frames,
}

impl Next {
    /// `graph`, built on `layout`.
    pub fn new(graph: Box<Graph>, layout: Layout) -> Box<Self> {
        Box::new(Self {
            graph,
            frames: Frames::new(layout),
        })
    }

    /// Takes over within the block that `running` just mixed, the last of `inputs` (`Graph::leave` came before it).
    /// The new graph first hears the blocks before that one, so its delays and lookaheads are full, then mixes it
    /// too, and the sound goes from the one to the other over it: nothing drops out or clicks, in the mix or for
    /// whoever listens to a part of it.
    pub fn take_over(&mut self, running: &mut Box<Graph>, inputs: &mut Inputs) {
        inputs.change(&mut self.frames);
        let (next, stride) = (&mut self.graph, inputs.layout().stride());
        let before = inputs.past().len() - 1;
        let heard = (next.latency().div_ceil(BLOCK) + SETTLE).min(before);
        for block in inputs.past().take(before).skip(before - heard) {
            next.process(block, stride, BLOCK);
        }
        let last = inputs.past().last().expect("never empty");
        next.take_over(running, last, stride, BLOCK);
        std::mem::swap(running, next);
    }
}
