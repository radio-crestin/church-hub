//! The open streams, one per device, each running a graph that every module adds its nodes to (record's taps,
//! fx's slots, listen's and measure's taps). A device's stream opens with its first node and closes with its last,
//! so nothing runs while no module needs the device. A stream whose device went away or changed under it is
//! dropped on the next `check`, and its modules are told.

use audio_io::{open_stream, Graph, GraphHandle, Node, NodeId, Stream, StreamInfo, StreamOptions};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet};
use std::sync::atomic::Ordering;
use std::sync::mpsc::{self, Receiver, Sender, TryRecvError};
use std::time::Duration;

/// How long a module that needs a device now waits for the thread that is opening it.
const OPENING_WAIT: Duration = Duration::from_secs(5);

struct Open {
    stream: Stream,
    graph: GraphHandle,
    nodes: BTreeSet<NodeId>,
    /// Those of `add_guest` among them.
    guests: BTreeSet<NodeId>,
    /// The thread `poll_node` opened it on ends with it: what a host makes there (WASAPI's COM) needs its thread.
    _opener: Option<Sender<()>>,
}

impl Open {
    fn new(device: &str, options: &StreamOptions) -> Result<Self, String> {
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
        Ok(Self {
            stream,
            graph: handle,
            nodes: BTreeSet::new(),
            guests: BTreeSet::new(),
            _opener: None,
        })
    }

    fn only_guests(&self) -> bool {
        self.nodes.len() == self.guests.len()
    }
}

/// A device a thread of its own is opening, and whether for a guest.
struct Opening {
    guest: bool,
    opened: Receiver<Result<Open, String>>,
}

#[derive(Default)]
pub struct Engine {
    streams: BTreeMap<String, Open>,
    opening: BTreeMap<String, Opening>,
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
        self.wait_for_opening(device)?;
        if self.streams.get(device).is_some_and(Open::only_guests) {
            self.close(device);
        }
        self.run_node(device, options, node)
    }

    /// Runs `node` on `device`'s stream for as long as nobody else needs that stream otherwise: a stream only
    /// guests use is closed for the next `add_node`, which opens it as it wants it (`runs` says whether the guest
    /// still does).
    pub fn add_guest(
        &mut self,
        device: &str,
        options: &StreamOptions,
        node: Box<dyn Node>,
    ) -> Result<NodeId, String> {
        self.wait_for_opening(device)?;
        let id = self.run_node(device, options, node)?;
        self.guest(device, id);
        Ok(id)
    }

    /// Runs the node `make` builds for `device`'s stream, without ever waiting for the device: a thread of its own
    /// opens it, and until it has, the answer is None: ask again. A `guest` gives way as `add_guest`'s does.
    pub fn poll_node(
        &mut self,
        device: &str,
        options: &StreamOptions,
        guest: bool,
        make: impl FnOnce(&StreamInfo) -> Box<dyn Node>,
    ) -> Option<Result<NodeId, String>> {
        if let Some(opening) = self.opening.get(device) {
            // One opened for a user is theirs to begin: with only a guest on it, they would close it again.
            if guest && !opening.guest {
                return None;
            }
            let opened = match opening.opened.try_recv() {
                Err(TryRecvError::Empty) => return None,
                Err(TryRecvError::Disconnected) => Err("It broke off while it opened".into()),
                Ok(opened) => opened,
            };
            let as_wanted = guest || !opening.guest;
            self.opening.remove(device);
            match opened {
                Err(e) => return Some(Err(e)),
                Ok(open) if as_wanted => {
                    self.streams.insert(device.into(), open);
                }
                Ok(_) => {}
            }
        } else if !guest && self.streams.get(device).is_some_and(Open::only_guests) {
            self.close(device);
        }
        let Some(open) = self.streams.get(device) else {
            self.open_apart(device, options, guest);
            return None;
        };
        let node = make(&open.stream.info);
        let added = self.run_node(device, options, node);
        if let (true, Ok(id)) = (guest, &added) {
            self.guest(device, *id);
        }
        Some(added)
    }

    /// The user, or the guest, who had `device` opened wants it no more: once open, its stream closes again.
    pub fn forget_opening(&mut self, device: &str, guest: bool) {
        if self.opening.get(device).is_some_and(|o| o.guest == guest) {
            self.opening.remove(device);
        }
    }

    /// Whether the node still runs: a guest's goes with the stream it gave up.
    pub fn runs(&self, device: &str, id: NodeId) -> bool {
        self.streams
            .get(device)
            .is_some_and(|open| open.nodes.contains(&id))
    }

    fn open_apart(&mut self, device: &str, options: &StreamOptions, guest: bool) {
        let (send, opened) = mpsc::channel();
        let (name, options) = (device.to_string(), options.clone());
        let spawned = std::thread::Builder::new()
            .name("open device".into())
            .spawn(move || {
                let (opener, closed) = mpsc::channel::<()>();
                let open = Open::new(&name, &options).map(|open| Open {
                    _opener: Some(opener),
                    ..open
                });
                if send.send(open).is_ok() {
                    let _ = closed.recv();
                }
            });
        if let Err(e) = spawned {
            crate::log!(Error, "no thread to open {device}: {e}");
        }
        self.opening
            .insert(device.into(), Opening { guest, opened });
    }

    /// Two at once would be in each other's way: takes over what the thread that opens `device` brings. A guest's
    /// stream closes here, as it would running.
    fn wait_for_opening(&mut self, device: &str) -> Result<(), String> {
        let Some(opening) = self.opening.get(device) else {
            return Ok(());
        };
        match opening.opened.recv_timeout(OPENING_WAIT) {
            Err(mpsc::RecvTimeoutError::Timeout) => {
                return Err(format!("{device} is taking long to open: it may have hung"));
            }
            Ok(Ok(open)) if !opening.guest => {
                self.streams.insert(device.into(), open);
            }
            // It couldn't open: the caller tries, and hears why.
            _ => {}
        }
        self.opening.remove(device);
        Ok(())
    }

    fn run_node(
        &mut self,
        device: &str,
        options: &StreamOptions,
        node: Box<dyn Node>,
    ) -> Result<NodeId, String> {
        if !self.streams.contains_key(device) {
            self.streams
                .insert(device.into(), Open::new(device, options)?);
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

    fn guest(&mut self, device: &str, id: NodeId) {
        let open = self.streams.get_mut(device).expect("runs the node");
        open.guests.insert(id);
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
        open.guests.remove(&id);
        open.graph.remove(id)?;
        if open.nodes.is_empty() {
            self.close(device);
        }
        Ok(())
    }

    /// The stream a new node would run on; None while guests are all it has, as it closes for that node.
    pub fn stream(&self, device: &str) -> Option<&Stream> {
        self.streams
            .get(device)
            .filter(|open| !open.only_guests())
            .map(|open| &open.stream)
    }

    pub fn is_idle(&self) -> bool {
        self.streams.is_empty() && self.opening.is_empty()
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
    fn a_guest_gives_its_stream_up_to_whoever_needs_it_and_shares_theirs() {
        let mut engine = Engine::default();
        let options = |buffer_frames| StreamOptions {
            buffer_frames,
            ..Default::default()
        };
        let node = || Box::new(Count(Default::default()));
        let guest = engine.add_guest("null", &options(1_024), node()).unwrap();
        assert!(engine.stream("null").is_none());

        let other = engine.add_node("null", &options(128), node()).unwrap();
        assert!(!engine.runs("null", guest));
        assert_eq!(engine.stream("null").unwrap().info.buffer_frames, 128);
        assert_eq!(engine.status()["streams"][0]["nodes"], 1);

        let guest = engine.add_guest("null", &options(1_024), node()).unwrap();
        assert_eq!(engine.stream("null").unwrap().info.buffer_frames, 128);
        engine.remove_node("null", other).unwrap();
        assert!(engine.runs("null", guest));
        engine.remove_node("null", guest).unwrap();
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
