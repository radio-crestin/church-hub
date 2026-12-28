//! The engine's control side, run by the audio daemon's request loop (`&mut self`, one action at a time): the
//! slots and their chains as the server sent them, the processor node on the device's shared stream, the
//! installed plug-ins' host processes, and the events the server hears (state, meters, plug-in states and
//! crashes).
//!
//! The engine runs only while a slot is active: the processor joins the device's stream with the first slot
//! and leaves it with the last. It keeps nothing on disk but the plug-in scan's cache: the server owns the
//! setup and sends it again when the engine starts.

mod build;
mod events;
mod plugins;
mod ping;
mod slots;
mod status;
#[cfg(test)]
mod tests;

pub use events::Emit;
pub use ping::{PingDone, PingResult};
pub use status::{EffectStatus, EngineStatus, SlotStatus, State};

use crate::config::{EffectConfig, Settings, SlotConfig};
use crate::hosted::{self, Catalog, Instance};
use crate::io::{NodeId, StreamOptions, Streams, MAX_CHANNELS};
use crate::processor::{EffectShared, Garbage, Processor, ProcessorHandle, SlotShared, TapShared};
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};

const DEFAULT_BUFFER: u32 = 64;
/// How often a wanted engine whose device wouldn't open (or went away) tries again.
const RETRY_INTERVAL: Duration = Duration::from_secs(2);
/// What a tap's ring holds: a reader that stalls this long loses blocks.
const TAP_SECONDS: f32 = 0.5;

struct EffectEntry {
    config: EffectConfig,
    key: u64,
    shared: Arc<EffectShared>,
    /// Samples of delay it adds, as read when it was last built for the running stream.
    latency: u32,
    /// The plug-in host running an installed plug-in for this effect.
    hosted: Option<Arc<Instance>>,
    /// Why its plug-in host last crashed or failed, so `fx.pluginCrashed` goes out once.
    failed: Option<String>,
}

impl EffectEntry {
    /// An installed plug-in the scan hasn't found (yet): the effect keeps its setup and state, plays as if
    /// it couldn't (dry in an insert, silent in a send), and starts once a scan finds it.
    fn plugin_missing(&self) -> bool {
        self.hosted.is_none() && hosted::is_hosted(&self.config.effect)
    }
}

struct SlotEntry {
    /// As the server sent it; `chain` follows the effects' own configs (`sync_chain`).
    config: SlotConfig,
    key: u64,
    shared: Arc<SlotShared>,
    effects: Vec<EffectEntry>,
    /// On the audio thread now.
    running: bool,
}

impl SlotEntry {
    fn sync_chain(&mut self) {
        self.config.chain = self.effects.iter().map(|e| e.config.clone()).collect();
    }

    fn effect(&self, id: &str) -> Result<&EffectEntry, String> {
        self.effects.iter().find(|e| e.config.id == id).ok_or_else(|| format!("Slot \"{}\" has no effect \"{id}\"", self.config.id))
    }
}

/// The processor node on the device's stream.
struct Attached {
    device: String,
    node: NodeId,
    handle: ProcessorHandle,
    sample_rate: u32,
    buffer_frames: u32,
    in_channels: usize,
    out_channels: usize,
    since: Instant,
}

struct TapEntry {
    key: u64,
    shared: Arc<TapShared>,
}

pub struct Engine {
    settings: Settings,
    slots: Vec<SlotEntry>,
    /// Readers of some inputs (the broadcast): they keep the engine running too.
    taps: Vec<TapEntry>,
    attached: Option<Attached>,
    /// Why the engine isn't running though it should (the device wouldn't open, or went away).
    problem: Option<String>,
    last_attempt: Option<Instant>,
    catalog: Arc<Catalog>,
    /// Where presets of installed plug-ins without a preset folder of their own (CLAP) are saved.
    plugin_presets: PathBuf,
    emit: Emit,
    next_key: u64,
    /// The server shows meters: `fx.meters` events go out on every tick.
    metering: bool,
    /// The latency ping on the audio thread, answered when its capture comes back.
    pending_ping: Option<ping::PendingPing>,
    /// What the last tick saw, to send events on changes only.
    last_state: Option<State>,
    scanning: bool,
}

impl Engine {
    /// An engine keeping its plug-in scan cache and saved plug-in presets in `data_dir` (none: in memory
    /// and a temporary folder), sending its events through `emit`. Nothing runs until `configure` names a device
    /// and a slot comes.
    pub fn new(data_dir: Option<PathBuf>, emit: Emit) -> Self {
        let catalog = Catalog::load(data_dir.as_ref().map(|d| d.join("plugins.json")));
        let plugin_presets = data_dir.unwrap_or_else(|| std::env::temp_dir().join("church-hub-hostfx")).join("plugin-presets");
        Self {
            settings: Settings::default(),
            slots: Vec::new(),
            taps: Vec::new(),
            attached: None,
            problem: None,
            last_attempt: None,
            catalog,
            plugin_presets,
            emit,
            next_key: 1,
            metering: false,
            pending_ping: None,
            last_state: None,
            scanning: false,
        }
    }

    fn next_key(&mut self) -> u64 {
        let key = self.next_key;
        self.next_key += 1;
        key
    }

    /// Changes the device, buffer or rate (the engine moves to them), or where the downloads are.
    pub fn configure(&mut self, streams: &mut dyn Streams, settings: Settings) -> Result<(), String> {
        if let Some(frames) = settings.buffer_frames {
            if !(16..=1024).contains(&frames) {
                return Err(format!("Buffer size {frames} is out of range (16-1024 samples)"));
            }
        }
        if let Some(rate) = settings.sample_rate.filter(|&rate| rate != 0) {
            if !(8_000..=384_000).contains(&rate) {
                return Err(format!("Sample rate {rate} Hz is out of range"));
            }
        }
        crate::fx::voice_isolator::model::set_paths(settings.model_path.clone(), settings.ort_lib_path.clone());
        let before = self.settings.clone();
        self.settings.merge(settings);
        let moved = (&before.device_id, before.buffer_frames, before.sample_rate) != (&self.settings.device_id, self.settings.buffer_frames, self.settings.sample_rate);
        if moved {
            self.detach(streams);
            self.problem = None;
        }
        self.sync_running(streams);
        Ok(())
    }

    pub fn settings(&self) -> &Settings {
        &self.settings
    }

    fn wanted(&self) -> bool {
        self.settings.device_id.is_some() && (!self.slots.is_empty() || !self.taps.is_empty())
    }

    /// Joins the device's stream when something needs the engine, and leaves it when nothing does.
    fn sync_running(&mut self, streams: &mut dyn Streams) {
        if !self.wanted() {
            // Nothing to run: a device that wouldn't open is no problem any more.
            self.problem = None;
        }
        match (self.wanted(), self.attached.is_some()) {
            (true, false) => self.attach(streams),
            (false, true) => self.detach(streams),
            _ => {}
        }
        self.say_state();
    }

    fn attach(&mut self, streams: &mut dyn Streams) {
        let Some(device) = self.settings.device_id.clone() else { return };
        self.last_attempt = Some(Instant::now());
        let buffer = self.settings.buffer_frames.unwrap_or(DEFAULT_BUFFER);
        let options = StreamOptions { sample_rate: self.settings.sample_rate, buffer_frames: buffer, ..StreamOptions::default() };
        let rate_asked = self.settings.sample_rate.unwrap_or(48_000) as f32;
        let (processor, handle) = Processor::new(MAX_CHANNELS, MAX_CHANNELS, buffer as usize, rate_asked);
        let node = match streams.add_node(&device, &options, Box::new(processor)) {
            Ok(node) => node,
            Err(error) => {
                eprintln!("hostfx: {error}");
                self.problem = Some(error);
                return;
            }
        };
        let info = &streams.stream_of(&device, node).expect("the stream a node was just added to").info;
        let mut handle = handle;
        handle.sample_rate = info.sample_rate as f32;
        self.attached = Some(Attached {
            device,
            node,
            handle,
            sample_rate: info.sample_rate,
            buffer_frames: info.buffer_frames,
            in_channels: (info.input_channels as usize).min(MAX_CHANNELS),
            out_channels: (info.output_channels as usize).min(MAX_CHANNELS),
            since: Instant::now(),
        });
        self.problem = None;
        for i in 0..self.slots.len() {
            self.add_to_running(i);
        }
        self.send_passthrough();
        for i in 0..self.taps.len() {
            self.install_tap(i);
        }
    }

    fn detach(&mut self, streams: &mut dyn Streams) {
        let Some(attached) = self.attached.take() else { return };
        if let Err(error) = streams.remove_node(&attached.device, attached.node) {
            eprintln!("hostfx: {error}");
        }
        for slot in self.slots.iter_mut() {
            slot.running = false;
        }
        self.ping_stalled(true);
    }

    /// A stream of the daemon's on `device` died (unplugged, or its rate changed), and the processor with it if it
    /// ran there. The engine joins the device again on a later tick.
    pub fn stream_lost(&mut self, streams: &dyn Streams, device: &str, reason: &str) {
        let lost = |a: &Attached| a.device == device && streams.stream_of(device, a.node).is_none();
        if self.attached.as_ref().is_some_and(lost) {
            self.attached = None;
            for slot in self.slots.iter_mut() {
                slot.running = false;
            }
            self.ping_stalled(true);
            self.problem = Some(format!("The audio device stopped ({reason}); waiting for it"));
            self.last_attempt = Some(Instant::now());
            self.say_state();
        }
    }

    /// The daemon's regular round (twice a second): frees what the audio thread gave back, answers the ping,
    /// joins the device again when due, keeps installed plug-ins running and their states with the server, and sends meters
    /// while they're on screen.
    pub fn tick(&mut self, streams: &mut dyn Streams) {
        self.replace_failed(streams);
        self.collect();
        self.ping_stalled(false);
        if self.wanted() && self.attached.is_none() && self.last_attempt.is_none_or(|t| t.elapsed() >= RETRY_INTERVAL) {
            self.attach(streams);
        }
        self.tick_hosted();
        self.say_state();
        self.say_scan();
        self.say_faults();
        if self.metering && self.attached.is_some() {
            self.say_meters();
        }
    }

    /// A processor whose block panicked adds nothing to the stream any more: it leaves the stream (which plays on
    /// for whoever else is on it) and a new one joins on the next retry, its slots built again from their configs.
    fn replace_failed(&mut self, streams: &mut dyn Streams) {
        if !self.attached.as_ref().is_some_and(|a| a.handle.failed()) {
            return;
        }
        eprintln!("hostfx: an effect failed on the audio thread; the effects start again");
        self.detach(streams);
        self.problem = Some("An effect failed; the effects start again".into());
        self.last_attempt = Some(Instant::now());
        self.say_state();
    }

    /// Takes back what the audio thread returned: frees slots and effects, answers a finished ping.
    fn collect(&mut self) {
        let Some(attached) = self.attached.as_mut() else { return };
        for item in attached.handle.collect() {
            if let Garbage::Ping(job) = item {
                self.ping_returned(job);
            }
        }
    }

    /// Meters as events on every tick (on) or none (off): only while the server shows them.
    pub fn set_metering(&mut self, on: bool) {
        self.metering = on;
    }

    /// A copy of some USB inputs (1-based), for a reader off the audio thread: it takes the ring with
    /// `TapShared::take_reader`, again after each restart. The engine runs while a tap exists.
    pub fn add_tap(&mut self, streams: &mut dyn Streams, inputs: &[u16]) -> Result<(u64, Arc<TapShared>), String> {
        if inputs.is_empty() || inputs.contains(&0) {
            return Err("A tap needs USB inputs, numbered from 1".into());
        }
        if self.taps.len() >= crate::processor::MAX_TAPS {
            return Err(format!("At most {} taps at once", crate::processor::MAX_TAPS));
        }
        let shared = Arc::new(TapShared::new(inputs.iter().map(|&c| usize::from(c) - 1).collect()));
        let key = self.next_key();
        self.taps.push(TapEntry { key, shared: shared.clone() });
        if self.attached.is_some() {
            self.install_tap(self.taps.len() - 1);
        } else {
            self.sync_running(streams);
        }
        Ok((key, shared))
    }

    /// Stops a tap; the engine stops too if nothing else needs it.
    pub fn remove_tap(&mut self, streams: &mut dyn Streams, key: u64) {
        self.taps.retain(|t| t.key != key);
        if let Some(attached) = self.attached.as_mut() {
            let _ = attached.handle.send(crate::processor::Command::RemoveTap(key));
        }
        self.sync_running(streams);
    }

    fn install_tap(&mut self, index: usize) {
        let Some(attached) = self.attached.as_mut() else { return };
        let entry = &self.taps[index];
        let tap = entry.shared.install(entry.key, attached.sample_rate, TAP_SECONDS);
        let _ = attached.handle.send(crate::processor::Command::AddTap(tap));
    }

    /// Leaves the stream (the daemon is closing). Installed plug-ins' hosts stop with their effects.
    pub fn shutdown(&mut self, streams: &mut dyn Streams) {
        self.detach(streams);
        self.slots.clear();
    }

    /// Nothing runs: no slot, no tap, not on a stream, no plug-in scan. The daemon may stop then.
    pub fn is_idle(&self) -> bool {
        self.slots.is_empty() && self.taps.is_empty() && self.attached.is_none() && !self.catalog.scanning()
    }
}
