//! The nodes a stream runs each block, in the order they were added: taps that copy channels out, effects that
//! write the output. Added and removed while the stream plays through a command ring; a removed node is handed back
//! to the control side to drop there, so the audio thread never frees memory.

use crate::block::Block;
use std::sync::atomic::{AtomicU64, Ordering};

/// Something that runs on the audio thread every block. It must not allocate, lock or block.
pub trait Node: Send {
    fn process(&mut self, block: &mut Block);
}

/// No two nodes of the process share one, so an id says too whether its stream was opened again since.
pub type NodeId = u64;

static NEXT_ID: AtomicU64 = AtomicU64::new(1);

/// The most nodes one stream runs at once.
pub const MAX_NODES: usize = 64;

enum Command {
    Add(NodeId, Box<dyn Node>),
    Remove(NodeId),
}

/// The audio thread's side: run it from the stream's callback.
pub struct Graph {
    nodes: Vec<(NodeId, Box<dyn Node>)>,
    commands: rtrb::Consumer<Command>,
    retired: rtrb::Producer<Box<dyn Node>>,
}

/// The control side: adds and removes nodes, and drops the removed ones.
pub struct GraphHandle {
    commands: rtrb::Producer<Command>,
    retired: rtrb::Consumer<Box<dyn Node>>,
    live: usize,
}

impl Graph {
    pub fn new() -> (Graph, GraphHandle) {
        let (commands, command_reader) = rtrb::RingBuffer::new(MAX_NODES * 2);
        let (retired, retired_reader) = rtrb::RingBuffer::new(MAX_NODES * 2);
        let graph = Graph {
            nodes: Vec::with_capacity(MAX_NODES),
            commands: command_reader,
            retired,
        };
        (
            graph,
            GraphHandle {
                commands,
                retired: retired_reader,
                live: 0,
            },
        )
    }

    /// Applies pending changes, then runs every node on the block.
    pub fn process(&mut self, block: &mut Block) {
        while let Ok(command) = self.commands.pop() {
            match command {
                Command::Add(id, node) => self.nodes.push((id, node)),
                Command::Remove(id) => {
                    if let Some(at) = self.nodes.iter().position(|(n, _)| *n == id) {
                        let (_, node) = self.nodes.remove(at);
                        // The ring holds twice MAX_NODES: there is always room.
                        let _ = self.retired.push(node);
                    }
                }
            }
        }
        for (_, node) in self.nodes.iter_mut() {
            node.process(block);
        }
    }
}

impl GraphHandle {
    /// Queues `node` to run from the next block on.
    pub fn add(&mut self, node: Box<dyn Node>) -> Result<NodeId, String> {
        self.collect();
        if self.live >= MAX_NODES {
            return Err(format!("A stream runs at most {MAX_NODES} nodes"));
        }
        let id = NEXT_ID.fetch_add(1, Ordering::Relaxed);
        self.commands
            .push(Command::Add(id, node))
            .map_err(|_| "The audio thread is not taking changes".to_string())?;
        self.live += 1;
        Ok(id)
    }

    /// Queues the node's removal; it is dropped here once the audio thread lets go of it.
    pub fn remove(&mut self, id: NodeId) -> Result<(), String> {
        self.collect();
        self.commands
            .push(Command::Remove(id))
            .map_err(|_| "The audio thread is not taking changes".to_string())?;
        self.live = self.live.saturating_sub(1);
        Ok(())
    }

    /// Drops the nodes the audio thread has removed.
    pub fn collect(&mut self) {
        while self.retired.pop().is_ok() {}
    }
}
