//! The broadcast mix as one graph:
//!
//! ```text
//! input ─▶ channel (trim, polarity, delay │ inserts │ fader, on-air) ─▶ groups ─┐
//!                                          └─ sends ─▶ effects buses ──────────┼─▶ master (inserts, fader, limiter)
//! ```
//!
//! Scalar and planar; sums are f64. Latency is compensated twice: channels are delayed to the slowest channel's
//! inserts, and buses to the slowest bus's, so nothing smears when an insert with lookahead is added. Every stage
//! can be probed. The master always ends with a true-peak limiter at −1 dBTP that can't be removed. The same graph
//! runs live (on the cards' inputs, on the mix thread) and offline (a render); `process` never allocates.

pub mod bus;
pub mod chain;
pub mod probe;
pub mod strip;
#[cfg(test)]
mod tests;

use super::config::{BroadcastConfig, InsertConfig, StripParams, FX_SENDS};
use super::layout::Layout;
use super::node::{Node, ProbePoint, Stage};
use bus::Bus;
use chain::{Chain, InsertShared};
use probe::{blend, feed, feed_with, Probe, MAX_PROBES};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Arc;
use strip::{fader_gain, Strip};

/// The master's last insert, always there.
pub fn safety_limiter() -> InsertConfig {
    InsertConfig {
        id: "safety".into(),
        effect: "ss-limiter".into(),
        preset: Some("Broadcast −1 dBTP".into()),
        ..Default::default()
    }
}

#[derive(Default)]
struct Solo {
    channels: Vec<bool>,
    groups: Vec<bool>,
    fx: Vec<bool>,
    master: bool,
    afl: bool,
    count: usize,
    mix: Vec<f32>,
}

/// One insert, for the control side: where it is and its shared state.
pub struct InsertHandle {
    pub node: Node,
    pub index: usize,
    pub id: String,
    pub effect: String,
    pub info: &'static church_hub_hostfx::plugin::PluginInfo,
    pub latency: usize,
    pub shared: Arc<InsertShared>,
}

pub struct Graph {
    pub sample_rate: f32,
    max_block: usize,
    pub names: Vec<String>,
    /// Each channel's column of the input; none: silence.
    sources: Vec<Option<usize>>,
    strips: Vec<Strip>,
    chains: Vec<Chain>,
    params: Vec<StripParams>,
    pan: Vec<(f32, f32)>,
    group_of: Vec<usize>,
    sends: Vec<[f32; FX_SENDS]>,
    pub groups: Vec<Bus>,
    pub fx: Vec<Bus>,
    pub master: Bus,
    lane: Vec<f32>,
    group_sum: Vec<f64>,
    fx_sum: Vec<f64>,
    bus: Vec<f32>,
    mix: Vec<f32>,
    keys: Vec<f32>,
    output: Vec<f32>,
    /// Channels whose input a playback replaces, and what it plays (planar, a run of `max_block` each).
    replaced: Vec<bool>,
    replacement: Vec<f32>,
    /// Boxed: a probe arrives and leaves as the box the control side made and frees, never (de)allocated here.
    #[allow(clippy::vec_box)]
    probes: Vec<Box<Probe>>,
    solo: Solo,
    channel_latency: usize,
    bus_latency: usize,
}

impl Graph {
    /// `layout`: where the channels' inputs lie in what `process` is given.
    pub fn build(
        config: &BroadcastConfig,
        layout: &Layout,
        sample_rate: f32,
        max_block: usize,
    ) -> Result<Self, String> {
        config.validate()?;
        let channels = config.channels.len();
        let mut chains = Vec::with_capacity(channels);
        for c in &config.channels {
            chains.push(
                Chain::new(&c.inserts, sample_rate, max_block, 1)
                    .map_err(|e| format!("{}: {e}", c.name))?,
            );
        }
        let groups = config
            .groups
            .iter()
            .map(|b| Bus::new(b, sample_rate, max_block))
            .collect::<Result<Vec<_>, _>>()?;
        let fx = config
            .fx
            .iter()
            .map(|b| Bus::new(b, sample_rate, max_block))
            .collect::<Result<Vec<_>, _>>()?;
        let mut master = Bus::new(&config.master, sample_rate, max_block)?;
        master.tail = Some(Chain::new(&[safety_limiter()], sample_rate, max_block, 2)?);
        let mut graph = Self {
            sample_rate,
            max_block,
            names: config.channels.iter().map(|c| c.name.clone()).collect(),
            sources: config
                .channels
                .iter()
                .map(|c| layout.column(c.card, c.source))
                .collect(),
            strips: (0..channels).map(|_| Strip::new(sample_rate)).collect(),
            chains,
            params: config.channels.iter().map(|c| c.strip).collect(),
            pan: vec![(0.0, 0.0); channels],
            group_of: vec![0; channels],
            sends: vec![[0.0; FX_SENDS]; channels],
            lane: vec![0.0; max_block],
            group_sum: vec![0.0; groups.len() * 2 * max_block],
            fx_sum: vec![0.0; FX_SENDS * max_block],
            bus: vec![0.0; 2 * max_block],
            mix: vec![0.0; 2 * max_block],
            keys: vec![0.0; groups.len() * 2 * max_block],
            output: vec![0.0; 2 * max_block],
            replaced: vec![false; channels],
            replacement: vec![0.0; channels * max_block],
            probes: Vec::with_capacity(MAX_PROBES),
            solo: Solo {
                channels: vec![false; channels],
                groups: vec![false; groups.len()],
                fx: vec![false; fx.len()],
                mix: vec![0.0; 2 * max_block],
                ..Default::default()
            },
            groups,
            fx,
            master,
            channel_latency: 0,
            bus_latency: 0,
        };
        graph.align();
        for c in 0..channels {
            graph.apply_strip(c, true);
        }
        Ok(graph)
    }

    fn align(&mut self) {
        self.channel_latency = self.chains.iter().map(Chain::latency).max().unwrap_or(0);
        self.bus_latency = self
            .groups
            .iter()
            .chain(&self.fx)
            .map(|b| b.chain.latency())
            .max()
            .unwrap_or(0);
        let max = self.bus_latency;
        for bus in self.groups.iter_mut().chain(self.fx.iter_mut()) {
            let own = bus.chain.latency();
            bus.set_alignment(max - own);
        }
    }

    /// Samples from a card input to the output.
    pub fn latency(&self) -> usize {
        self.channel_latency
            + self.bus_latency
            + self.master.chain.latency()
            + self.master.tail.as_ref().map_or(0, Chain::latency)
    }

    pub fn channels(&self) -> usize {
        self.names.len()
    }

    /// New mixer settings for channel `c` (a params-only change). Allocation-free.
    pub fn set_strip(&mut self, c: usize, strip: &StripParams) {
        if c < self.params.len() {
            self.params[c] = *strip;
            self.apply_strip(c, false);
        }
    }

    fn apply_strip(&mut self, c: usize, jump: bool) {
        let strip = self.params[c];
        let compensation = self.channel_latency - self.chains[c].latency();
        self.strips[c].set(&strip, compensation, jump);
        self.group_of[c] = (strip.group as usize).min(self.groups.len().saturating_sub(1));
        // Constant power: −3 dB on each side in the centre.
        let angle = (strip.pan.clamp(-1.0, 1.0) + 1.0) * std::f32::consts::FRAC_PI_4;
        self.pan[c] = (angle.cos(), angle.sin());
        for (s, &db) in strip.sends_db.iter().enumerate() {
            self.sends[c][s] = if s < self.fx.len() {
                fader_gain(db)
            } else {
                0.0
            };
        }
    }

    /// Opens or closes channel `c` (console follow, profile); it fades over ~30 ms.
    pub fn set_open(&mut self, c: usize, open: bool) {
        if let Some(strip) = self.strips.get_mut(c) {
            strip.open = open;
        }
    }

    pub fn set_bus_fader(&mut self, node: Node, db: f32) {
        if let Some(bus) = self.bus_mut(node) {
            bus.set_fader(db);
        }
    }

    fn bus_mut(&mut self, node: Node) -> Option<&mut Bus> {
        match node {
            Node::Group { index } => self.groups.get_mut(index as usize),
            Node::Fx { index } => self.fx.get_mut(index as usize),
            Node::Master => Some(&mut self.master),
            Node::Channel { .. } => None,
        }
    }

    /// Solos a strip: the monitor point then hears the soloed ones (none: the master). The mix doesn't change.
    pub fn set_solo(&mut self, node: Node, on: bool) {
        let flag = match node {
            Node::Channel { index } => self.solo.channels.get_mut(index as usize),
            Node::Group { index } => self.solo.groups.get_mut(index as usize),
            Node::Fx { index } => self.solo.fx.get_mut(index as usize),
            Node::Master => Some(&mut self.solo.master),
        };
        if let Some(flag) = flag {
            *flag = on;
        }
        let s = &self.solo;
        self.solo.count = s
            .channels
            .iter()
            .chain(&s.groups)
            .chain(&s.fx)
            .filter(|&&x| x)
            .count()
            + usize::from(s.master);
    }

    pub fn clear_solo(&mut self) {
        let s = &mut self.solo;
        s.channels
            .iter_mut()
            .chain(s.groups.iter_mut())
            .chain(s.fx.iter_mut())
            .for_each(|x| *x = false);
        s.master = false;
        s.count = 0;
    }

    /// Channels heard after their fader (AFL) or before it (PFL, the default).
    pub fn set_solo_afl(&mut self, afl: bool) {
        self.solo.afl = afl;
    }

    /// Every insert (the safety limiter last), for the control side.
    pub fn inserts(&self) -> Vec<InsertHandle> {
        let mut out = Vec::new();
        let mut push = |node: Node, chain: &Chain| {
            for (index, i) in chain.inserts.iter().enumerate() {
                out.push(InsertHandle {
                    node,
                    index,
                    id: i.id.clone(),
                    effect: i.effect.clone(),
                    info: i.info,
                    latency: i.latency,
                    shared: i.shared.clone(),
                });
            }
        };
        for (c, chain) in self.chains.iter().enumerate() {
            push(Node::Channel { index: c as u16 }, chain);
        }
        for (g, bus) in self.groups.iter().enumerate() {
            push(Node::Group { index: g as u8 }, &bus.chain);
        }
        for (f, bus) in self.fx.iter().enumerate() {
            push(Node::Fx { index: f as u8 }, &bus.chain);
        }
        push(Node::Master, &self.master.chain);
        if let Some(tail) = &self.master.tail {
            push(Node::Master, tail);
        }
        // The tail's inserts count on from the master's own.
        let tail = self.master.tail.as_ref().map_or(0, |t| t.inserts.len());
        let first = out.len() - tail;
        for (k, handle) in out[first..].iter_mut().enumerate() {
            handle.index = self.master.chain.inserts.len() + k;
        }
        out
    }

    /// The next block is its last: `take_over` on the new graph follows it.
    pub fn leave(&mut self) {
        self.probes.iter_mut().for_each(|probe| probe.leave());
    }

    /// Takes over from `old` within a block it mixed last (after `leave`): mixes the same one, and goes over from the
    /// one's sound to the other's, in the mix and in every probe. Allocation-free.
    pub fn take_over(&mut self, old: &mut Graph, input: &[f32], stride: usize, frames: usize) {
        // A recording that plays goes on in the same channels.
        let channels = self.channels().min(old.channels());
        self.replaced[..channels].copy_from_slice(&old.replaced[..channels]);
        let played = channels * self.max_block;
        self.replacement[..played].copy_from_slice(&old.replacement[..played]);
        old.pass_probes_to(self, frames);
        self.process(input, stride, frames);
        for (n, x) in self.output[..2 * frames].iter_mut().enumerate() {
            *x = blend(old.output[n], *x, n / 2, frames);
        }
    }

    /// Hands every probe to `other`, where its part is by name now; one whose part is gone ends, and stays here to be
    /// freed with this graph.
    fn pass_probes_to(&mut self, other: &mut Graph, frames: usize) {
        let mut i = 0;
        while i < self.probes.len() {
            match self.node_in(other, self.probes[i].point.node) {
                Some(node) if other.probes.len() < MAX_PROBES => {
                    let mut probe = self.probes.swap_remove(i);
                    probe.arrive(node);
                    other.probes.push(probe);
                }
                _ => {
                    self.probes[i].end(frames);
                    i += 1;
                }
            }
        }
    }

    /// Where the part at `node` is in `other`: the one of the same name.
    fn node_in(&self, other: &Graph, node: Node) -> Option<Node> {
        let bus = |here: &[Bus], there: &[Bus], index: u8| {
            let at = usize::from(index);
            place(&here.get(at)?.name, at, there.iter().map(|b| &b.name)).map(|i| i as u8)
        };
        Some(match node {
            Node::Channel { index } => {
                let at = usize::from(index);
                let index = place(self.names.get(at)?, at, other.names.iter())? as u16;
                Node::Channel { index }
            }
            Node::Group { index } => Node::Group {
                index: bus(&self.groups, &other.groups, index)?,
            },
            Node::Fx { index } => Node::Fx {
                index: bus(&self.fx, &other.fx, index)?,
            },
            Node::Master => Node::Master,
        })
    }

    pub fn has_node(&self, node: Node) -> bool {
        match node {
            Node::Channel { index } => (index as usize) < self.channels(),
            Node::Group { index } => (index as usize) < self.groups.len(),
            Node::Fx { index } => (index as usize) < self.fx.len(),
            Node::Master => true,
        }
    }

    pub fn add_probe(&mut self, probe: Box<Probe>) -> Result<(), Box<Probe>> {
        if self.probes.len() >= MAX_PROBES || !self.has_node(probe.point.node) {
            return Err(probe);
        }
        self.probes.push(probe);
        Ok(())
    }

    pub fn remove_probe(&mut self, key: u64) -> Option<Box<Probe>> {
        let i = self.probes.iter().position(|p| p.key == key)?;
        Some(self.probes.swap_remove(i))
    }

    /// The channels a playback replaces (true: it plays `replacement_mut(c)` instead of the card).
    pub fn set_replaced(&mut self, c: usize, on: bool) {
        if let Some(r) = self.replaced.get_mut(c) {
            *r = on;
        }
    }

    pub fn replacement_mut(&mut self, c: usize) -> &mut [f32] {
        &mut self.replacement[c * self.max_block..(c + 1) * self.max_block]
    }

    /// Mixes one block. `input` is interleaved with `stride` channels; returns the stereo output, interleaved
    /// (`output` gives it again).
    /// `frames` must not exceed the graph's max block. Allocation-free.
    pub fn process(&mut self, input: &[f32], stride: usize, frames: usize) -> &[f32] {
        let frames = frames.min(self.max_block);
        let mb = self.max_block;
        self.group_sum.fill(0.0);
        self.fx_sum.fill(0.0);
        let soloed = self.solo.count > 0;
        if soloed {
            self.solo.mix.fill(0.0);
        }
        for c in 0..self.names.len() {
            let node = Node::Channel { index: c as u16 };
            let lane = &mut self.lane[..frames];
            if self.replaced[c] {
                let from = &self.replacement[c * mb..c * mb + frames];
                self.strips[c].input(from, 1, 0, lane);
            } else if let Some(source) = self.sources[c] {
                self.strips[c].input(input, stride, source, lane);
            } else {
                self.strips[c].input(&[], 1, 0, lane);
            }
            feed(
                &mut self.probes,
                ProbePoint {
                    node,
                    stage: Stage::Input,
                },
                &self.lane,
                mb,
                frames,
            );
            if !self.chains[c].is_empty() {
                let probes = &mut self.probes;
                self.chains[c].process(&mut self.lane, frames, &self.keys, mb, |k, d| {
                    feed(
                        probes,
                        ProbePoint {
                            node,
                            stage: Stage::After(k as u8),
                        },
                        d,
                        mb,
                        frames,
                    )
                });
            }
            let ((left, right), lane) = (self.pan[c], &self.lane);
            let panned = ProbePoint {
                node,
                stage: Stage::Panned,
            };
            feed_with(&mut self.probes, panned, frames, |i, side| {
                lane[i] * if side == 0 { left } else { right }
            });
            let solo_here = soloed && self.solo.channels[c];
            if solo_here && !self.solo.afl {
                for (i, &x) in self.lane[..frames].iter().enumerate() {
                    self.solo.mix[i] += x;
                    self.solo.mix[mb + i] += x;
                }
            }
            self.strips[c].output(&mut self.lane[..frames]);
            feed(
                &mut self.probes,
                ProbePoint {
                    node,
                    stage: Stage::Output,
                },
                &self.lane,
                mb,
                frames,
            );
            if solo_here && self.solo.afl {
                for (i, &x) in self.lane[..frames].iter().enumerate() {
                    self.solo.mix[i] += x * left;
                    self.solo.mix[mb + i] += x * right;
                }
            }
            let g = self.group_of[c];
            let (l_base, r_base) = ((2 * g) * mb, (2 * g + 1) * mb);
            for (i, &x) in self.lane[..frames].iter().enumerate() {
                self.group_sum[l_base + i] += (x * left) as f64;
                self.group_sum[r_base + i] += (x * right) as f64;
            }
            for s in 0..self.fx.len() {
                let send = self.sends[c][s];
                if send > 0.0 {
                    for (i, &x) in self.lane[..frames].iter().enumerate() {
                        self.fx_sum[s * mb + i] += (x * send) as f64;
                    }
                }
            }
        }
        self.mix.fill(0.0);
        for g in 0..self.groups.len() {
            for c in 0..2 {
                let base = (2 * g + c) * mb;
                for i in 0..frames {
                    self.bus[c * mb + i] = self.group_sum[base + i] as f32;
                }
            }
            // This group's sum keys the inserts keyed from it (they hear it a block late).
            self.keys[2 * g * mb..(2 * g + 2) * mb].copy_from_slice(&self.bus);
            self.groups[g].process(
                Node::Group { index: g as u8 },
                &mut self.bus,
                mb,
                frames,
                &self.keys,
                &mut self.probes,
            );
            add(&mut self.mix, &self.bus, mb, frames);
            if soloed && self.solo.groups[g] {
                add(&mut self.solo.mix, &self.bus, mb, frames);
            }
        }
        for s in 0..self.fx.len() {
            for i in 0..frames {
                let x = self.fx_sum[s * mb + i] as f32;
                self.bus[i] = x;
                self.bus[mb + i] = x;
            }
            self.fx[s].process(
                Node::Fx { index: s as u8 },
                &mut self.bus,
                mb,
                frames,
                &self.keys,
                &mut self.probes,
            );
            add(&mut self.mix, &self.bus, mb, frames);
            if soloed && self.solo.fx[s] {
                add(&mut self.solo.mix, &self.bus, mb, frames);
            }
        }
        // The master: its inserts and fader, then the safety limiter; its Output probe hears it after the limiter.
        let probes = &mut self.probes;
        self.master
            .process(Node::Master, &mut self.mix, mb, frames, &self.keys, probes);
        if soloed && self.solo.master {
            add(&mut self.solo.mix, &self.mix, mb, frames);
        }
        let monitor = ProbePoint {
            node: Node::Master,
            stage: Stage::Monitor,
        };
        let heard = if soloed { &self.solo.mix } else { &self.mix };
        feed(probes, monitor, heard, mb, frames);
        for i in 0..frames {
            self.output[2 * i] = self.mix[i];
            self.output[2 * i + 1] = self.mix[mb + i];
        }
        self.output(frames)
    }

    /// The last block mixed, stereo, interleaved.
    pub fn output(&self, frames: usize) -> &[f32] {
        &self.output[..2 * frames]
    }

    /// Opens or closes channel `c` at once (a new graph, before it plays).
    pub fn jump_open(&mut self, c: usize, open: bool) {
        if let Some(strip) = self.strips.get_mut(c) {
            strip.jump_open(open);
        }
    }

    /// Channel `c`'s levels since the last call: peaks in and out, mean square in, its on-air gain.
    pub fn take_channel_levels(&mut self, c: usize) -> Option<(f32, f32, f32, f32)> {
        let s = self.strips.get_mut(c)?;
        let power = s.power_in / s.power_frames.max(1) as f32;
        let levels = (s.peak_in, s.peak_out, power, s.on_air());
        s.peak_in = 0.0;
        s.peak_out = 0.0;
        s.power_in = 0.0;
        s.power_frames = 0;
        Some(levels)
    }

    /// A bus's peaks since the last call.
    pub fn take_bus_peaks(&mut self, node: Node) -> Option<[f32; 2]> {
        let bus = self.bus_mut(node)?;
        let peak = bus.peak;
        bus.peak = [0.0; 2];
        Some(peak)
    }
}

/// Where `name`, at `at` before, is among `names`: still there, else the first of that name.
fn place<'a>(
    name: &str,
    at: usize,
    names: impl Iterator<Item = &'a String> + Clone,
) -> Option<usize> {
    let stayed = names.clone().nth(at).is_some_and(|n| n == name);
    stayed
        .then_some(at)
        .or_else(|| names.clone().position(|n| n == name))
}

fn add(mix: &mut [f32], bus: &[f32], stride: usize, frames: usize) {
    for c in 0..2 {
        for i in 0..frames {
            mix[c * stride + i] += bus[c * stride + i];
        }
    }
}

pub(crate) fn store_max(cell: &AtomicU32, value: f32) {
    if value > f32::from_bits(cell.load(Ordering::Relaxed)) {
        cell.store(value.to_bits(), Ordering::Relaxed);
    }
}
