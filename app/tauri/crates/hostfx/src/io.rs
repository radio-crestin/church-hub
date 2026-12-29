//! The audio daemon's streams the engine runs on: audio-io's types, and `Streams`, what church-hub-audio's engine
//! offers its modules (it implements it in its `fx` module): the engine's processor is one node on a device's
//! shared stream, opened with the first node and closed with the last.

pub use audio_io::{Block, Latency, Node, NodeId, StatsSnapshot, Stream, StreamOptions, MAX_CHANNELS};

/// What the daemon offers a module: its nodes on a device's shared stream.
pub trait Streams {
    /// Runs `node` on `device`'s stream, opening it with `options` when none that has their sides is open yet (else
    /// the stream as it runs: check `stream_of` for its rate and channels).
    fn add_node(&mut self, device: &str, options: &StreamOptions, node: Box<dyn Node>) -> Result<NodeId, String>;
    fn remove_node(&mut self, device: &str, id: NodeId) -> Result<(), String>;
    /// The stream the node runs on; None once that stream is lost.
    fn stream_of(&self, device: &str, id: NodeId) -> Option<&Stream>;
}

/// Streams without a sound card, for the unit and integration tests: audio-io's `null` device, and `null-loopback`, the null device with each block's output fed
/// back as the next block's input, as a console loops a USB return to a USB send for a latency ping.
pub mod null {
    use super::*;
    use audio_io::{open_stream, Graph, GraphHandle};
    use std::collections::{BTreeMap, BTreeSet};

    pub const NULL_DEVICE_ID: &str = "null";
    pub const NULL_LOOPBACK_ID: &str = "null-loopback";
    const CHANNELS: usize = 32;

    #[derive(Default)]
    pub struct NullStreams {
        open: BTreeMap<String, (Stream, GraphHandle, BTreeSet<NodeId>)>,
    }

    impl NullStreams {
        pub fn is_idle(&self) -> bool {
            self.open.is_empty()
        }
    }

    impl Streams for NullStreams {
        fn add_node(&mut self, device: &str, options: &StreamOptions, node: Box<dyn Node>) -> Result<NodeId, String> {
            if !self.open.contains_key(device) {
                let (mut graph, handle) = Graph::new();
                let stream = match device {
                    NULL_DEVICE_ID => open_stream(device, options, Box::new(move |block| graph.process(block)))?,
                    NULL_LOOPBACK_ID => {
                        let mut looped = Loopback::new(graph, options.buffer_frames.clamp(16, 1024) as usize);
                        open_stream(NULL_DEVICE_ID, options, Box::new(move |block| looped.process(block)))?
                    }
                    other => return Err(format!("No audio device {other}")),
                };
                self.open.insert(device.to_owned(), (stream, handle, BTreeSet::new()));
            }
            let (_, handle, nodes) = self.open.get_mut(device).expect("opened above");
            let id = handle.add(node)?;
            nodes.insert(id);
            Ok(id)
        }

        fn remove_node(&mut self, device: &str, id: NodeId) -> Result<(), String> {
            let (_, handle, nodes) = self.open.get_mut(device).ok_or_else(|| format!("No stream open on {device}"))?;
            if !nodes.remove(&id) {
                return Err(format!("No node {id} on {device}"));
            }
            handle.remove(id)?;
            if nodes.is_empty() {
                self.open.remove(device);
            }
            Ok(())
        }

        fn stream_of(&self, device: &str, id: NodeId) -> Option<&Stream> {
            let (stream, _, nodes) = self.open.get(device)?;
            nodes.contains(&id).then_some(stream)
        }
    }

    /// Runs the graph on its own buffers: the previous block's output as input, its output copied to the device.
    struct Loopback {
        graph: Graph,
        input: Vec<Vec<f32>>,
        output: Vec<Vec<f32>>,
    }

    impl Loopback {
        fn new(graph: Graph, frames: usize) -> Self {
            Self { graph, input: vec![vec![0.0; frames]; CHANNELS], output: vec![vec![0.0; frames]; CHANNELS] }
        }

        fn process(&mut self, block: &mut Block) {
            let frames = block.frames.min(self.input[0].len());
            {
                let ins: [&[f32]; CHANNELS] = std::array::from_fn(|c| &self.input[c][..frames]);
                let mut channels = self.output.iter_mut();
                let mut outs: [&mut [f32]; CHANNELS] = std::array::from_fn(|_| {
                    let channel = &mut channels.next().expect("channel")[..frames];
                    channel.fill(0.0);
                    channel
                });
                let mut own = Block { input: &ins, output: &mut outs, frames, sample_rate: block.sample_rate, position: block.position };
                self.graph.process(&mut own);
            }
            for (c, out) in self.output.iter().enumerate() {
                self.input[c][..frames].copy_from_slice(&out[..frames]);
                if let Some(device) = block.output.get_mut(c) {
                    device[..frames].copy_from_slice(&out[..frames]);
                }
            }
        }
    }
}
