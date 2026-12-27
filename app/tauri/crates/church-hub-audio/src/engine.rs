//! The open streams, one per device as a rule, each running a graph that every module adds its nodes to (record's taps,
//! fx's slots, listen's and measure's taps). A device's stream opens with its first node and closes with its last,
//! so nothing runs while no module needs the device. A node that needs a side the open stream hasn't (a recording
//! played to the outputs of a card a mix has open for its inputs alone) gets a stream of its own beside it, which the
//! one that runs never notices: opening it anew with both sides would tear its sound. A stream whose device went away
//! or changed under it is dropped on the next `check`, and its modules are told.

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
        !self.nodes.is_empty() && self.nodes.len() == self.guests.len()
    }

    /// Whether it has the sides `options` ask for.
    fn serves(&self, options: &StreamOptions) -> bool {
        let info = &self.stream.info;
        (!options.input || info.input_channels > 0) && (!options.output || info.output_channels > 0)
    }

    /// An ASIO driver runs both sides as one: an output closed while the input goes on would repeat its last blocks.
    fn closes_with_the_others(&self) -> bool {
        self.stream.info.host == "ASIO"
    }
}

/// A device a thread of its own is opening, and whether for a guest.
struct Opening {
    guest: bool,
    opened: Receiver<Result<Open, String>>,
}

#[derive(Default)]
pub struct Engine {
    /// Each device's, in the order they opened: whoever needs an input or an output joins the first that has it, so
    /// all who listen to a card read the same stream, by the same count of frames.
    streams: BTreeMap<String, Vec<Open>>,
    opening: BTreeMap<String, Opening>,
}

// The modules' API: record.* (CH-292), fx.* (CH-295), listen.*/monitor.* (CH-293) and measure.* (CH-294) call it.
#[allow(dead_code)]
impl Engine {
    /// Runs `node` on `device`'s stream, opening it with `options` when no module has one open that has the sides they
    /// ask for (else that one is used as it is: check `stream_of` for its rate and channels).
    pub fn add_node(
        &mut self,
        device: &str,
        options: &StreamOptions,
        node: Box<dyn Node>,
    ) -> Result<NodeId, String> {
        self.wait_for_opening(device)?;
        self.send_guests_away(device);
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
                Ok(open) if as_wanted => self.keep(device, open),
                Ok(_) => {}
            }
        } else if !guest {
            self.send_guests_away(device);
        }
        let Some(open) = self.serving(device, options) else {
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
        self.stream_of(device, id).is_some()
    }

    fn all(&self, device: &str) -> &[Open] {
        self.streams.get(device).map_or(&[], Vec::as_slice)
    }

    fn serving(&self, device: &str, options: &StreamOptions) -> Option<&Open> {
        self.all(device).iter().find(|open| open.serves(options))
    }

    fn running(&mut self, device: &str, id: NodeId) -> Option<&mut Open> {
        let all = self.streams.get_mut(device)?;
        all.iter_mut().find(|open| open.nodes.contains(&id))
    }

    fn keep(&mut self, device: &str, open: Open) {
        self.streams.entry(device.into()).or_default().push(open);
    }

    /// What a stream on `device` opens with. Beside one that runs it takes that one's rate and buffer, which most
    /// hosts keep for the whole device: others would change them under its sound.
    fn beside(&self, device: &str, options: &StreamOptions) -> StreamOptions {
        let options = options.clone();
        match self.all(device).first().map(|open| &open.stream.info) {
            Some(runs) => StreamOptions {
                sample_rate: Some(runs.sample_rate),
                buffer_frames: runs.buffer_frames,
                ..options
            },
            None => options,
        }
    }

    fn open_apart(&mut self, device: &str, options: &StreamOptions, guest: bool) {
        let (send, opened) = mpsc::channel();
        let (name, options) = (device.to_string(), self.beside(device, options));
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
                self.opening.remove(device);
                self.keep(device, open);
            }
            // It couldn't open: the caller tries, and hears why.
            _ => {
                self.opening.remove(device);
            }
        }
        Ok(())
    }

    fn run_node(
        &mut self,
        device: &str,
        options: &StreamOptions,
        node: Box<dyn Node>,
    ) -> Result<NodeId, String> {
        if self.serving(device, options).is_none() {
            let open = Open::new(device, &self.beside(device, options))?;
            self.keep(device, open);
        }
        let open = self
            .streams
            .get_mut(device)
            .and_then(|all| all.iter_mut().find(|open| open.serves(options)))
            .ok_or_else(|| format!("{device} opened without the side asked for"))?;
        let id = open.graph.add(node);
        if let Ok(id) = &id {
            open.nodes.insert(*id);
        }
        self.close_unused(device);
        id
    }

    fn guest(&mut self, device: &str, id: NodeId) {
        let open = self.running(device, id).expect("runs the node");
        open.guests.insert(id);
    }

    /// Stops running a node; the device's stream closes with its last node.
    pub fn remove_node(&mut self, device: &str, id: NodeId) -> Result<(), String> {
        let open = self
            .running(device, id)
            .ok_or_else(|| format!("No node {id} on {device}"))?;
        open.nodes.remove(&id);
        open.guests.remove(&id);
        let removed = open.graph.remove(id);
        self.close_unused(device);
        removed
    }

    /// The stream a node that needs what `options` ask for would join; None when one would open for it. While guests
    /// are all a stream has, it closes for that node.
    pub fn stream(&self, device: &str, options: &StreamOptions) -> Option<&Stream> {
        self.serving(device, options)
            .filter(|open| !open.only_guests())
            .map(|open| &open.stream)
    }

    /// The stream a node runs on.
    pub fn stream_of(&self, device: &str, id: NodeId) -> Option<&Stream> {
        self.all(device)
            .iter()
            .find(|open| open.nodes.contains(&id))
            .map(|open| &open.stream)
    }

    /// What `device` runs at, whichever side of it is open: a stream opened beside takes the same rate and buffer.
    pub fn info(&self, device: &str) -> Option<&StreamInfo> {
        self.all(device)
            .iter()
            .find(|open| !open.only_guests())
            .map(|open| &open.stream.info)
    }

    pub fn rate(&self, device: &str) -> Option<u32> {
        self.info(device).map(|info| info.sample_rate)
    }

    pub fn is_idle(&self) -> bool {
        self.streams.is_empty() && self.opening.is_empty()
    }

    /// Every open stream: what it runs at, its latency and its counters.
    pub fn status(&self) -> Value {
        let streams: Vec<Value> = self
            .streams
            .values()
            .flatten()
            .map(|open| json!({ "info": open.stream.info, "latency": open.stream.latency(), "stats": open.stream.stats.snapshot(), "nodes": open.nodes.len() }))
            .collect();
        json!({ "streams": streams })
    }

    /// Drops the nodes the audio threads let go of, and the streams that died: the devices of those are returned
    /// with why, for the modules whose nodes run no more (`runs`) to stop what they ran there.
    pub fn check(&mut self) -> Vec<(String, &'static str)> {
        let mut lost = Vec::new();
        for (device, all) in self.streams.iter_mut() {
            all.retain_mut(|open| {
                open.graph.collect();
                // The flags only: a snapshot would restart the load peak `devices.streams` reports.
                let stats = &open.stream.stats;
                let why = if stats.gone.load(Ordering::Relaxed) {
                    "gone"
                } else if stats.invalidated.load(Ordering::Relaxed) {
                    "invalidated"
                } else {
                    return true;
                };
                crate::log!(Warning, "stream on {device} lost ({why})");
                lost.push((device.clone(), why));
                false
            });
        }
        for (device, _) in &lost {
            self.close_unused(device);
        }
        lost
    }

    /// A stream only guests use closes for whoever needs the device next, who opens it as they want it.
    fn send_guests_away(&mut self, device: &str) {
        self.close_where(device, Open::only_guests);
    }

    fn close_unused(&mut self, device: &str) {
        let in_use = self.all(device).iter().any(|open| !open.nodes.is_empty());
        self.close_where(device, |open| {
            open.nodes.is_empty() && !(in_use && open.closes_with_the_others())
        });
    }

    fn close_where(&mut self, device: &str, closes: impl Fn(&Open) -> bool) {
        let Some(all) = self.streams.get_mut(device) else {
            return;
        };
        for open in all.extract_if(.., |open| closes(open)) {
            crate::log!(Info, "closed {}", open.stream.info.device_name);
        }
        if all.is_empty() {
            self.streams.remove(device);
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

    fn buffer(engine: &Engine) -> Option<u32> {
        let stream = engine.stream("null", &StreamOptions::default());
        stream.map(|s| s.info.buffer_frames)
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
        assert_eq!(buffer(&engine), Some(128));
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
        assert_eq!((buffer(&engine), engine.rate("null")), (None, None));

        let other = engine.add_node("null", &options(128), node()).unwrap();
        assert!(!engine.runs("null", guest));
        assert_eq!(buffer(&engine), Some(128));
        assert_eq!(engine.status()["streams"][0]["nodes"], 1);

        let guest = engine.add_guest("null", &options(1_024), node()).unwrap();
        assert_eq!(buffer(&engine), Some(128));
        engine.remove_node("null", other).unwrap();
        assert!(engine.runs("null", guest));
        engine.remove_node("null", guest).unwrap();
        assert!(engine.is_idle());
    }

    /// What a mix, a recording played beside it and a sweep need of one card.
    #[test]
    fn a_node_that_needs_an_output_plays_beside_the_stream_that_only_listens() {
        let mut engine = Engine::default();
        let needs = |input, output, buffer_frames| StreamOptions {
            input,
            output,
            buffer_frames,
            ..Default::default()
        };
        let node = || Box::new(Count(Default::default()));
        let (listens, plays) = (needs(true, false, 128), needs(false, true, 64));
        let heard = Arc::new(AtomicU64::new(0));
        let mix = engine
            .add_node("null", &listens, Box::new(Count(heard.clone())))
            .unwrap();
        assert!(engine.stream("null", &plays).is_none());

        let track = engine.add_node("null", &plays, node()).unwrap();
        let info = |engine: &Engine, id| engine.stream_of("null", id).unwrap().info.clone();
        let (its, mixes) = (info(&engine, track), info(&engine, mix));
        assert_eq!((its.input_channels, its.output_channels), (0, 32));
        assert_eq!(its.buffer_frames, 128, "the running stream's");
        assert_eq!((mixes.input_channels, mixes.output_channels), (32, 0));

        // Whoever listens next reads the stream the mix reads, and whoever plays, the player's.
        let more = [&listens, &plays].map(|o| engine.add_node("null", o, node()).unwrap());
        assert_eq!(engine.status()["streams"].as_array().unwrap().len(), 2);
        for id in [track, more[0], more[1]] {
            engine.remove_node("null", id).unwrap();
        }
        assert_eq!(engine.status()["streams"].as_array().unwrap().len(), 1);
        let before = heard.load(Ordering::Relaxed);
        wait_for(|| heard.load(Ordering::Relaxed) > before);
        engine.remove_node("null", mix).unwrap();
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
