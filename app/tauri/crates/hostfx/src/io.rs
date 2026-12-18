//! STAND-IN for CH-292's `audio-io` crate and the stream side of its `church-hub-audio` daemon, shaped like
//! them so swapping in the real ones is a small change: `Block`, `Node`, `StreamOptions`, `Stream` (its
//! `info`, `stats` and `latency()`) are audio-io's; `Streams` is what church-hub-audio's `Engine` offers its
//! modules (`add_node`, `remove_node`, `stream`). When the daemon routes `fx.*` here, this file becomes
//! `pub use audio_io::{…}` plus `impl Streams for church_hub_audio::Engine`.
//!
//! `NullStreams` runs the silent `null` device on a clock thread (no sound card: tests, CI, the TS side's
//! e2e), and `null-loopback`, which feeds each block's output back as the next block's input, as a console
//! loops a USB return to a USB send for a latency ping.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

/// The most channels a stream carries each way.
pub const MAX_CHANNELS: usize = 128;
pub const NULL_DEVICE_ID: &str = "null";
pub const NULL_LOOPBACK_ID: &str = "null-loopback";
const NULL_CHANNELS: usize = 32;
const NULL_SAMPLE_RATE: u32 = 48_000;
const BUFFER_RANGE: (u32, u32) = (16, 1024);

/// One period of audio. `input[c]` and `output[c]` hold `frames` samples of channel `c`; the output starts silent.
pub struct Block<'a, 'b> {
    pub input: &'a [&'b [f32]],
    pub output: &'a mut [&'b mut [f32]],
    pub frames: usize,
    pub sample_rate: u32,
    /// Frames the stream had run before this block.
    pub position: u64,
}

/// Something that runs on the audio thread every block. It must not allocate, lock or block.
pub trait Node: Send {
    fn process(&mut self, block: &mut Block);
}

pub type NodeId = u64;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct StreamOptions {
    /// None: the device's own rate.
    pub sample_rate: Option<u32>,
    /// Frames per period, 16-1024.
    pub buffer_frames: u32,
    pub input: bool,
    pub output: bool,
    pub cushion_blocks: Option<u32>,
}

impl Default for StreamOptions {
    fn default() -> Self {
        Self { sample_rate: None, buffer_frames: 64, input: true, output: true, cushion_blocks: None }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Latency {
    pub input_frames: u32,
    pub output_frames: u32,
    pub cushion_frames: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StreamInfo {
    pub device_id: String,
    pub device_name: String,
    pub host: String,
    pub sample_rate: u32,
    pub buffer_frames: u32,
    pub input_channels: u16,
    pub output_channels: u16,
}

#[derive(Default)]
pub struct StreamStats {
    pub gone: AtomicBool,
    pub invalidated: AtomicBool,
    pub xruns: AtomicU64,
    pub late_callbacks: AtomicU64,
    pub callbacks: AtomicU64,
    /// Share of the period spent in the callback: smoothed average and the peak since last read (f32 bits).
    pub load_avg: AtomicU32,
    pub load_peak: AtomicU32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StatsSnapshot {
    pub gone: bool,
    pub invalidated: bool,
    pub xruns: u64,
    pub late_callbacks: u64,
    pub callbacks: u64,
    pub cpu_load: f32,
    pub cpu_load_peak: f32,
}

impl StreamStats {
    fn record(&self, load: f32) {
        let average = f32::from_bits(self.load_avg.load(Ordering::Relaxed));
        self.load_avg.store((average * 0.99 + load * 0.01).to_bits(), Ordering::Relaxed);
        if load > f32::from_bits(self.load_peak.load(Ordering::Relaxed)) {
            self.load_peak.store(load.to_bits(), Ordering::Relaxed);
        }
        if load > 1.0 {
            self.late_callbacks.fetch_add(1, Ordering::Relaxed);
        }
        self.callbacks.fetch_add(1, Ordering::Relaxed);
    }

    /// The counters now; the load peak starts again from zero.
    pub fn snapshot(&self) -> StatsSnapshot {
        StatsSnapshot {
            gone: self.gone.load(Ordering::Relaxed),
            invalidated: self.invalidated.load(Ordering::Relaxed),
            xruns: self.xruns.load(Ordering::Relaxed),
            late_callbacks: self.late_callbacks.load(Ordering::Relaxed),
            callbacks: self.callbacks.load(Ordering::Relaxed),
            cpu_load: f32::from_bits(self.load_avg.load(Ordering::Relaxed)),
            cpu_load_peak: f32::from_bits(self.load_peak.swap(0, Ordering::Relaxed)),
        }
    }
}

/// A running stream; stops when dropped.
pub struct Stream {
    pub info: StreamInfo,
    pub stats: Arc<StreamStats>,
    clock: Option<(Arc<AtomicBool>, JoinHandle<()>)>,
}

impl Stream {
    pub fn latency(&self) -> Latency {
        Latency { input_frames: self.info.buffer_frames, output_frames: self.info.buffer_frames, cushion_frames: 0 }
    }
}

impl Drop for Stream {
    fn drop(&mut self) {
        if let Some((stop, thread)) = self.clock.take() {
            stop.store(true, Ordering::Relaxed);
            let _ = thread.join();
        }
    }
}

/// What the daemon offers a module: its nodes on a device's shared stream, opened with the first node and closed
/// with the last.
pub trait Streams {
    /// Runs `node` on `device`'s stream, opening it with `options` when it isn't open yet (else the stream as it
    /// runs: check `stream` for its rate and channels).
    fn add_node(&mut self, device: &str, options: &StreamOptions, node: Box<dyn Node>) -> Result<NodeId, String>;
    fn remove_node(&mut self, device: &str, id: NodeId) -> Result<(), String>;
    fn stream(&self, device: &str) -> Option<&Stream>;
}

enum GraphCommand {
    Add(NodeId, Box<dyn Node>),
    Remove(NodeId),
}

struct Open {
    stream: Stream,
    commands: rtrb::Producer<GraphCommand>,
    retired: rtrb::Consumer<Box<dyn Node>>,
    nodes: Vec<NodeId>,
}

/// The stand-in daemon's streams: the `null` and `null-loopback` devices only.
#[derive(Default)]
pub struct NullStreams {
    open: BTreeMap<String, Open>,
    next_id: NodeId,
}

impl NullStreams {
    /// Drops the nodes the audio threads let go of.
    pub fn collect(&mut self) {
        for open in self.open.values_mut() {
            while open.retired.pop().is_ok() {}
        }
    }

    pub fn is_idle(&self) -> bool {
        self.open.is_empty()
    }
}

impl Streams for NullStreams {
    fn add_node(&mut self, device: &str, options: &StreamOptions, node: Box<dyn Node>) -> Result<NodeId, String> {
        if !self.open.contains_key(device) {
            let loopback = match device {
                NULL_DEVICE_ID => false,
                NULL_LOOPBACK_ID => true,
                other => return Err(format!("No audio device {other} (this stand-in runs the null devices only)")),
            };
            self.open.insert(device.to_owned(), open_null(device, options, loopback)?);
        }
        let open = self.open.get_mut(device).expect("opened above");
        self.next_id += 1;
        let id = self.next_id;
        open.commands.push(GraphCommand::Add(id, node)).map_err(|_| "The audio thread is not taking changes".to_string())?;
        open.nodes.push(id);
        Ok(id)
    }

    fn remove_node(&mut self, device: &str, id: NodeId) -> Result<(), String> {
        let open = self.open.get_mut(device).ok_or_else(|| format!("No stream open on {device}"))?;
        let at = open.nodes.iter().position(|&n| n == id).ok_or_else(|| format!("No node {id} on {device}"))?;
        open.nodes.remove(at);
        open.commands.push(GraphCommand::Remove(id)).map_err(|_| "The audio thread is not taking changes".to_string())?;
        if open.nodes.is_empty() {
            self.open.remove(device);
        }
        Ok(())
    }

    fn stream(&self, device: &str) -> Option<&Stream> {
        self.open.get(device).map(|open| &open.stream)
    }
}

const MAX_NODES: usize = 64;

/// A clock thread running the graph every period, with silent input (or, looped back, the last block's output).
fn open_null(device: &str, options: &StreamOptions, loopback: bool) -> Result<Open, String> {
    let frames = options.buffer_frames.clamp(BUFFER_RANGE.0, BUFFER_RANGE.1) as usize;
    let sample_rate = options.sample_rate.unwrap_or(NULL_SAMPLE_RATE);
    let (commands, mut command_reader) = rtrb::RingBuffer::<GraphCommand>::new(MAX_NODES * 2);
    let (mut retired_writer, retired) = rtrb::RingBuffer::<Box<dyn Node>>::new(MAX_NODES * 2);
    let stats = Arc::new(StreamStats::default());
    let stop = Arc::new(AtomicBool::new(false));
    let (stats_in, stopping) = (stats.clone(), stop.clone());
    let period = Duration::from_secs_f64(frames as f64 / sample_rate as f64);
    let thread = std::thread::Builder::new()
        .name("hostfx-null".into())
        .spawn(move || {
            let _realtime = crate::realtime::ProAudio::join(true);
            crate::denormals::flush_to_zero();
            let mut nodes: Vec<(NodeId, Box<dyn Node>)> = Vec::with_capacity(MAX_NODES);
            let mut input = vec![vec![0.0f32; frames]; NULL_CHANNELS];
            let mut output = vec![vec![0.0f32; frames]; NULL_CHANNELS];
            let mut position = 0u64;
            let mut next = Instant::now() + period;
            while !stopping.load(Ordering::Relaxed) {
                let started = Instant::now();
                while let Ok(command) = command_reader.pop() {
                    match command {
                        GraphCommand::Add(id, node) => nodes.push((id, node)),
                        GraphCommand::Remove(id) => {
                            if let Some(at) = nodes.iter().position(|(n, _)| *n == id) {
                                let _ = retired_writer.push(nodes.remove(at).1);
                            }
                        }
                    }
                }
                for (i, o) in input.iter_mut().zip(output.iter_mut()) {
                    if loopback {
                        i.copy_from_slice(o);
                    } else {
                        i.fill(0.0);
                    }
                    o.fill(0.0);
                }
                {
                    let ins: [&[f32]; NULL_CHANNELS] = std::array::from_fn(|c| input[c].as_slice());
                    let mut outs_iter = output.iter_mut();
                    let mut outs: [&mut [f32]; NULL_CHANNELS] = std::array::from_fn(|_| outs_iter.next().expect("channel").as_mut_slice());
                    let mut block = Block { input: &ins, output: &mut outs, frames, sample_rate, position };
                    for (_, node) in nodes.iter_mut() {
                        node.process(&mut block);
                    }
                }
                position += frames as u64;
                stats_in.record(started.elapsed().as_secs_f32() / period.as_secs_f32());
                let now = Instant::now();
                if next > now {
                    std::thread::sleep(next - now);
                } else if now - next > period * 4 {
                    next = now;
                }
                next += period;
            }
        })
        .map_err(|e| e.to_string())?;
    let info = StreamInfo {
        device_id: device.to_owned(),
        device_name: if loopback { "No sound card (looped back)" } else { "No sound card" }.to_owned(),
        host: "null".into(),
        sample_rate,
        buffer_frames: frames as u32,
        input_channels: NULL_CHANNELS as u16,
        output_channels: NULL_CHANNELS as u16,
    };
    Ok(Open { stream: Stream { info, stats, clock: Some((stop, thread)) }, commands, retired, nodes: Vec::new() })
}
