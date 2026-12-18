//! The open streams, one per device, each running a graph that every module adds its nodes to (record's taps,
//! fx's slots, listen's and measure's taps). A device's stream opens with its first node and closes with its last,
//! so nothing runs while no module needs the device. A stream whose device went away or changed under it is
//! dropped on the next `check`, and its modules are told.

use audio_io::{open_stream, Graph, GraphHandle, Node, NodeId, Stream, StreamOptions};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet};
use std::sync::atomic::Ordering;

struct Open {
    stream: Stream,
    graph: GraphHandle,
    nodes: BTreeSet<NodeId>,
}

#[derive(Default)]
pub struct Engine {
    streams: BTreeMap<String, Open>,
}

// The modules' API: record.* (CH-292), fx.* (CH-295), listen.*/monitor.* (CH-293) and measure.* (CH-294) call it.
#[allow(dead_code)]
impl Engine {
    /// Runs `node` on `device`'s stream, opening it with `options` when no module has it open yet (else the
    /// stream already running is used as it is: check `stream_info` for its rate and channels).
    pub fn add_node(
        &mut self,
        device: &str,
        options: &StreamOptions,
        node: Box<dyn Node>,
    ) -> Result<NodeId, String> {
        if !self.streams.contains_key(device) {
            let (mut graph, handle) = Graph::new();
            let stream = open_stream(device, options, Box::new(move |block| graph.process(block)))?;
            crate::log!(
                Info,
                "opened {} ({}, {} Hz, {} in / {} out, {} frames)",
                stream.info.device_name,
                stream.info.host,
                stream.info.sample_rate,
                stream.info.input_channels,
                stream.info.output_channels,
                stream.info.buffer_frames
            );
            self.streams.insert(
                device.into(),
                Open {
                    stream,
                    graph: handle,
                    nodes: BTreeSet::new(),
                },
            );
        }
        let open = self.streams.get_mut(device).expect("opened above");
        let id = open.graph.add(node);
        if open.nodes.is_empty() && id.is_err() {
            self.close(device);
        }
        let id = id?;
        self.streams
            .get_mut(device)
            .expect("still open")
            .nodes
            .insert(id);
        Ok(id)
    }

    /// Stops running a node; the device's stream closes with its last node.
    pub fn remove_node(&mut self, device: &str, id: NodeId) -> Result<(), String> {
        let open = self
            .streams
            .get_mut(device)
            .ok_or_else(|| format!("No stream open on {device}"))?;
        if !open.nodes.remove(&id) {
            return Err(format!("No node {id} on {device}"));
        }
        open.graph.remove(id)?;
        if open.nodes.is_empty() {
            self.close(device);
        }
        Ok(())
    }

    pub fn stream(&self, device: &str) -> Option<&Stream> {
        self.streams.get(device).map(|open| &open.stream)
    }

    pub fn is_idle(&self) -> bool {
        self.streams.is_empty()
    }

    /// Every open stream: what it runs at, its latency and its counters.
    pub fn status(&self) -> Value {
        let streams: Vec<Value> = self
            .streams
            .values()
            .map(|open| json!({ "info": open.stream.info, "latency": open.stream.latency(), "stats": open.stream.stats.snapshot(), "nodes": open.nodes.len() }))
            .collect();
        json!({ "streams": streams })
    }

    /// Drops the nodes the audio threads let go of, and the streams that died: the devices of those are returned
    /// with why, for their modules to stop what they ran there.
    pub fn check(&mut self) -> Vec<(String, &'static str)> {
        let mut lost = Vec::new();
        for (device, open) in self.streams.iter_mut() {
            open.graph.collect();
            // The flags only: a snapshot would restart the load peak `devices.streams` reports.
            let stats = &open.stream.stats;
            if stats.gone.load(Ordering::Relaxed) {
                lost.push((device.clone(), "gone"));
            } else if stats.invalidated.load(Ordering::Relaxed) {
                lost.push((device.clone(), "invalidated"));
            }
        }
        for (device, why) in &lost {
            crate::log!(Warning, "stream on {device} lost ({why})");
            self.streams.remove(device);
        }
        lost
    }

    fn close(&mut self, device: &str) {
        if let Some(open) = self.streams.remove(device) {
            crate::log!(Info, "closed {}", open.stream.info.device_name);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use audio_io::Block;
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::sync::Arc;
    use std::time::{Duration, Instant};

    struct Count(Arc<AtomicU64>);
    impl Node for Count {
        fn process(&mut self, block: &mut Block) {
            self.0.fetch_add(block.frames as u64, Ordering::Relaxed);
        }
    }

    fn wait_for(what: impl Fn() -> bool) {
        let until = Instant::now() + Duration::from_secs(2);
        while !what() {
            assert!(Instant::now() < until, "timed out");
            std::thread::sleep(Duration::from_millis(5));
        }
    }

    #[test]
    fn a_device_stream_opens_with_its_first_node_and_closes_with_its_last() {
        let mut engine = Engine::default();
        let options = StreamOptions {
            buffer_frames: 128,
            ..Default::default()
        };
        let (a, b) = (Arc::new(AtomicU64::new(0)), Arc::new(AtomicU64::new(0)));
        let first = engine
            .add_node("null", &options, Box::new(Count(a.clone())))
            .unwrap();
        let second = engine
            .add_node("null", &options, Box::new(Count(b.clone())))
            .unwrap();
        wait_for(|| a.load(Ordering::Relaxed) > 0 && b.load(Ordering::Relaxed) > 0);
        assert_eq!(engine.stream("null").unwrap().info.buffer_frames, 128);
        assert_eq!(engine.status()["streams"][0]["nodes"], 2);

        engine.remove_node("null", first).unwrap();
        assert!(!engine.is_idle());
        assert!(engine.remove_node("null", first).is_err());
        engine.remove_node("null", second).unwrap();
        assert!(engine.is_idle());
    }

    #[test]
    fn an_unknown_device_opens_nothing() {
        let mut engine = Engine::default();
        let err = engine
            .add_node(
                "no-such-card",
                &StreamOptions::default(),
                Box::new(Count(Default::default())),
            )
            .unwrap_err();
        assert!(err.contains("no-such-card"), "{err}");
        assert!(engine.is_idle());
    }
}
