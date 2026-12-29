//! The broadcast mix's monitor point (the soloed strips while any is soloed, else the master), or one part of the
//! mix alone, for `monitor.start {source: "broadcast"}`: headphones and phones hear the livestream's own mix as the
//! hall's is heard. A running mix publishes itself here; the monitor takes a probe on it and lets go of it when it
//! stops. A probe follows its part by name through a new setup, and ends when the part is gone (`Graph::take_over`).

use super::config::BroadcastConfig;
use super::graph::probe::{Probe, ProbeReader};
use super::model::Model;
use super::node::{Node, ProbePoint, Stage};
use super::run::commands::Command;
use super::run::shared::Shared;
use crate::protocol::Failure;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex};

/// Monitor probes' keys, far above the mix's own (which count up from 0).
static NEXT_KEY: AtomicU64 = AtomicU64::new(1 << 40);
static SOURCE: Mutex<Option<Source>> = Mutex::new(None);

/// What a running mix publishes.
pub struct Source {
    pub model: Arc<Mutex<Model>>,
    pub shared: Arc<Shared>,
    pub rate: u32,
}

/// The monitor's side: what it hears of the mix, interleaved stereo at `rate`.
pub struct MonitorFeed {
    reader: ProbeReader,
    pub rate: u32,
    key: u64,
    commands: Sender<Command>,
    shared: Arc<Shared>,
}

/// Publishes a running mix.
pub fn publish(source: Source) {
    *SOURCE.lock().expect("monitor source lock") = Some(source);
}

/// Withdraws the mix that owns `shared` (one published since stays).
pub fn withdraw(shared: &Arc<Shared>) {
    let mut slot = SOURCE.lock().expect("monitor source lock");
    if slot
        .as_ref()
        .is_some_and(|s| Arc::ptr_eq(&s.shared, shared))
    {
        *slot = None;
    }
}

/// A feed of the broadcast mix, while it runs: its monitor point, or the part `node` alone.
pub(crate) fn monitor_reader(node: Option<Node>) -> Result<MonitorFeed, Failure> {
    let source = SOURCE.lock().expect("monitor source lock");
    let stopped = || Failure::failed("The broadcast mix isn't running");
    let source = source.as_ref().ok_or_else(stopped)?;
    // Under the lock, so the part is where the graph that takes the probe has it.
    let model = source.model.lock().expect("model lock");
    let point = match node {
        None => ProbePoint {
            node: Node::Master,
            stage: Stage::Monitor,
        },
        Some(node) => part(&model.config, node).map_err(Failure::bad_request)?,
    };
    let key = NEXT_KEY.fetch_add(1, Ordering::Relaxed);
    let (probe, reader) = Probe::new(key, point, source.rate, 1.0);
    let sent = model.commands.send(Command::AddProbe(probe));
    sent.map_err(|_| stopped())?;
    Ok(MonitorFeed {
        reader,
        rate: source.rate,
        key,
        commands: model.commands.clone(),
        shared: source.shared.clone(),
    })
}

/// Where a part of the mix is heard alone: a bus as it goes into the master, a channel as `Stage::Panned` says.
fn part(config: &BroadcastConfig, node: Node) -> Result<ProbePoint, String> {
    let (kind, index, count, stage) = match node {
        Node::Channel { index } => (
            "channel",
            usize::from(index),
            config.channels.len(),
            Stage::Panned,
        ),
        Node::Group { index } => (
            "group",
            usize::from(index),
            config.groups.len(),
            Stage::Output,
        ),
        Node::Fx { index } => (
            "effects bus",
            usize::from(index),
            config.fx.len(),
            Stage::Output,
        ),
        Node::Master => return Err("`node` is a channel, a group or an effects bus".into()),
    };
    if index >= count {
        return Err(format!(
            "The broadcast mix has no {kind} {}: it has {count}",
            index + 1
        ));
    }
    Ok(ProbePoint { node, stage })
}

impl MonitorFeed {
    /// Whatever the mix gave since the last read, appended to `out`.
    pub fn read_into(&mut self, out: &mut Vec<f32>) {
        self.reader.drain(out);
    }

    /// The mix stopped, or the part it plays is gone: nothing more will come.
    pub fn ended(&self) -> bool {
        self.shared.stop.load(Ordering::Relaxed) || self.reader.ended()
    }
}

impl Drop for MonitorFeed {
    fn drop(&mut self) {
        // The mix may have stopped already: its probes went with it.
        let _ = self.commands.send(Command::RemoveProbe(self.key));
    }
}
