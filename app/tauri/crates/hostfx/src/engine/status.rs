//! `fx.status`: the engine, its device and stream, and each slot and effect as it runs.

use super::{Engine, SlotEntry};
use crate::config::Settings;
use crate::hosted::HostedStatus;
use crate::io::{Latency, StatsSnapshot, Streams};
use crate::plugin::Params;
use serde::Serialize;
use std::collections::BTreeMap;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum State {
    /// No slot (or no device chosen): nothing runs.
    Stopped,
    /// Wanted, not on its device yet.
    Starting,
    Running,
    /// The device wouldn't open or went away; tried again every few seconds.
    Error,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunningDevice {
    pub id: String,
    pub sample_rate: u32,
    pub buffer_frames: u32,
    pub inputs: usize,
    pub outputs: usize,
    pub uptime_seconds: u64,
    /// The stream's latency and counters (xruns, late callbacks, CPU load), as the daemon reports them.
    pub latency: Option<Latency>,
    pub stats: Option<StatsSnapshot>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EffectStatus {
    pub id: String,
    pub effect: String,
    pub bypass: bool,
    /// The effect's own latency (lookahead), in samples.
    pub latency: u32,
    /// Its share of each buffer's time, percent: smoothed, and the worst since the last read.
    pub cpu: f32,
    pub cpu_peak: f32,
    /// What it reports (`ParamInfo::meter`), such as gain reduction in dB, by id.
    pub meters: BTreeMap<&'static str, f32>,
    /// An installed plug-in's state and live numbers.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hosted: Option<HostedStatus>,
    /// The installed plug-in wasn't found by a scan: the effect waits for it.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub not_installed: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SlotStatus {
    pub id: String,
    /// On the audio thread (false: the engine isn't running, or its channels aren't on this device).
    pub active: bool,
    pub problem: Option<String>,
    /// The chain's latency, in samples.
    pub latency: u32,
    /// Peak levels since the last read, linear 0-1+.
    pub peak_in: f32,
    pub peak_out: f32,
    pub effects: Vec<EffectStatus>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineStatus {
    pub state: State,
    pub message: Option<String>,
    pub settings: Settings,
    pub device: Option<RunningDevice>,
    pub slots: Vec<SlotStatus>,
}

/// The effect's meters by id.
pub(super) fn meters(params: &Params) -> BTreeMap<&'static str, f32> {
    params.info().iter().enumerate().filter(|(_, p)| p.meter).map(|(i, p)| (p.id, params.get(i))).collect()
}

impl Engine {
    pub fn status(&mut self, streams: &dyn Streams) -> EngineStatus {
        self.collect();
        let device = self.attached.as_ref().map(|a| {
            let stream = streams.stream_of(&a.device, a.node);
            RunningDevice {
                id: a.device.clone(),
                sample_rate: a.sample_rate,
                buffer_frames: a.buffer_frames,
                inputs: a.in_channels,
                outputs: a.out_channels,
                uptime_seconds: a.since.elapsed().as_secs(),
                latency: stream.map(|s| s.latency()),
                stats: stream.map(|s| s.stats.snapshot()),
            }
        });
        let slots = self.slots.iter().map(|slot| self.slot_status(slot)).collect();
        EngineStatus { state: self.state(), message: self.problem.clone(), settings: self.settings.clone(), device, slots }
    }

    fn slot_status(&self, slot: &SlotEntry) -> SlotStatus {
        let (peak_in, peak_out) = slot.shared.take_peaks();
        let effects: Vec<EffectStatus> = slot
            .effects
            .iter()
            .map(|e| {
                let (cpu, cpu_peak) = e.shared.take_cpu();
                let hosted = e.hosted.as_ref().map(|h| h.live_status());
                EffectStatus {
                    id: e.config.id.clone(),
                    effect: e.config.effect.clone(),
                    bypass: e.config.bypass,
                    latency: hosted.as_ref().map_or(e.latency, |h| h.latency),
                    cpu,
                    cpu_peak,
                    meters: meters(&e.shared.params),
                    hosted,
                    not_installed: e.plugin_missing(),
                }
            })
            .collect();
        let problem = match (&self.attached, self.settings.device_id.is_some()) {
            (Some(a), _) => channel_problem(&slot.config, a.in_channels, a.out_channels),
            (None, false) => Some("No audio device is chosen for Host FX".into()),
            (None, true) => self.problem.clone(),
        };
        SlotStatus {
            id: slot.config.id.clone(),
            active: slot.running,
            problem,
            latency: effects.iter().filter(|e| !e.bypass).map(|e| e.latency).sum(),
            peak_in,
            peak_out,
            effects,
        }
    }
}

/// Why a slot can't run on a device with `ins` / `outs` channels.
pub(super) fn channel_problem(slot: &crate::config::SlotConfig, ins: usize, outs: usize) -> Option<String> {
    let max_in = slot.inputs.iter().copied().max().unwrap_or(0) as usize;
    let max_out = slot.outputs.iter().copied().max().unwrap_or(0) as usize;
    let max_through = slot.passthrough.iter().copied().max().unwrap_or(0) as usize;
    (max_in.max(max_through) > ins || max_out.max(max_through) > outs).then(|| format!("Uses USB {} but the device has {ins} in / {outs} out", max_in.max(max_out).max(max_through)))
}
