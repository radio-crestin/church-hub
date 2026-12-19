//! The broadcast mix's monitor point (the soloed strips while any is soloed, else the master), for
//! `monitor.start {source: "broadcast"}`: headphones and phones hear the livestream's own mix as the hall's is
//! heard. A running mix publishes itself here; the monitor takes a probe on it and lets go of it when it stops.

use super::graph::probe::{Probe, ProbeReader};
use super::node::{Node, ProbePoint, Stage};
use super::run::commands::Command;
use super::run::shared::Shared;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex};

/// Monitor probes' keys, far above the mix's own (which count up from 0).
static NEXT_KEY: AtomicU64 = AtomicU64::new(1 << 40);
static SOURCE: Mutex<Option<Source>> = Mutex::new(None);

/// What a running mix publishes.
pub struct Source {
    pub commands: Sender<Command>,
    pub shared: Arc<Shared>,
    pub rate: u32,
}

/// The monitor's side: the mix's monitor point, interleaved stereo at `rate`.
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

/// A feed of the broadcast mix's monitor point, while the mix runs.
pub(crate) fn monitor_reader() -> Option<MonitorFeed> {
    let source = SOURCE.lock().expect("monitor source lock");
    let source = source.as_ref()?;
    let key = NEXT_KEY.fetch_add(1, Ordering::Relaxed);
    let point = ProbePoint {
        node: Node::Master,
        stage: Stage::Monitor,
    };
    let (probe, reader) = Probe::new(key, point, source.rate, 1.0);
    source.commands.send(Command::AddProbe(probe)).ok()?;
    Some(MonitorFeed {
        reader,
        rate: source.rate,
        key,
        commands: source.commands.clone(),
        shared: source.shared.clone(),
    })
}

impl MonitorFeed {
    /// Whatever the mix gave since the last read, appended to `out`.
    pub fn read_into(&mut self, out: &mut Vec<f32>) {
        self.reader.drain(out);
    }

    /// The mix stopped: nothing more will come.
    pub fn ended(&self) -> bool {
        self.shared.stop.load(Ordering::Relaxed)
    }
}

impl Drop for MonitorFeed {
    fn drop(&mut self) {
        // The mix may have stopped already: its probes went with it.
        let _ = self.commands.send(Command::RemoveProbe(self.key));
    }
}
