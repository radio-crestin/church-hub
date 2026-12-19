//! An ordered chain of inserts on a channel or a bus, each one of Host FX's built-in effects (`fx::create`).
//! Bypass crossfades against the dry signal delayed by the insert's latency, so switching an insert never moves
//! the timing or clicks. The chain's latency is the sum of its inserts', so the graph can line every path up.
//! Parameters and bypass live in `InsertShared` (atomics): the control side sets them while the mix runs, and the
//! effects smooth every move themselves.

use super::super::config::InsertConfig;
use church_hub_hostfx::dsp::DelayLine;
use church_hub_hostfx::plugin::{AudioBlock, Params, Plugin, PluginInfo};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::Arc;
use std::time::Instant;

const FADE_SECONDS: f32 = 0.01;

/// What the control side and the mix thread share about one insert: atomics only.
pub struct InsertShared {
    pub params: Params,
    pub bypass: AtomicBool,
    /// Its share of a block's time, percent (f32 bits), smoothed.
    pub cpu: AtomicU32,
    /// Highest absolute sample out since the last read (f32 bits).
    pub peak_out: AtomicU32,
}

impl InsertShared {
    fn record_cpu(&self, percent: f32) {
        let average = f32::from_bits(self.cpu.load(Ordering::Relaxed));
        self.cpu.store(
            (average + 0.05 * (percent - average)).to_bits(),
            Ordering::Relaxed,
        );
    }

    pub fn cpu(&self) -> f32 {
        f32::from_bits(self.cpu.load(Ordering::Relaxed))
    }

    /// The effect's meters (gain reduction…) by parameter id.
    pub fn meters(&self) -> impl Iterator<Item = (&'static str, f32)> + '_ {
        self.params
            .info()
            .iter()
            .enumerate()
            .filter(|(_, p)| p.meter)
            .map(|(i, p)| (p.id, self.params.get(i)))
    }
}

/// Parameters that set an effect's lookahead, and so its latency: a change rebuilds the graph to line it up again.
pub const LATENCY_PARAMS: [(&str, &str); 2] = [
    ("ss-limiter", "attackMs"),
    ("ss-dynamics", "timing.lookaheadMs"),
];

/// An insert's latency-setting values (its own, else its preset's), to tell whether a change moves its latency.
pub fn latency_settings(config: &InsertConfig) -> Vec<Option<f32>> {
    LATENCY_PARAMS
        .iter()
        .filter(|(effect, _)| *effect == config.effect)
        .map(|(_, id)| {
            config.params.get(*id).copied().or_else(|| {
                let info = church_hub_hostfx::fx::create(&config.effect)?.info();
                let preset = info.preset(config.preset.as_deref()?)?;
                preset.values.iter().find(|(p, _)| p == id).map(|(_, v)| *v)
            })
        })
        .collect()
}

/// Makes an insert's effect with its preset, then its parameters, applied.
pub fn builtin(config: &InsertConfig) -> Result<(Box<dyn Plugin>, Arc<InsertShared>), String> {
    let plugin = church_hub_hostfx::fx::create(&config.effect)
        .ok_or_else(|| format!("No effect \"{}\"", config.effect))?;
    let params = Params::new(plugin.info().params);
    if let Some(name) = &config.preset {
        let preset = plugin
            .info()
            .preset(name)
            .ok_or_else(|| format!("\"{}\" has no preset \"{name}\"", config.effect))?;
        for (id, value) in preset.values {
            if let Some(i) = params.index_of(id) {
                params.set(i, *value);
            }
        }
    }
    for (id, value) in &config.params {
        let i = params
            .index_of(id)
            .ok_or_else(|| format!("\"{}\" has no parameter \"{id}\"", config.effect))?;
        params.set(i, *value);
    }
    let shared = Arc::new(InsertShared {
        params,
        bypass: AtomicBool::new(config.bypass),
        cpu: AtomicU32::new(0),
        peak_out: AtomicU32::new(0),
    });
    Ok((plugin, shared))
}

/// Sets a running insert's parameters and bypass to what `config` says (a params-only change).
pub fn update(shared: &InsertShared, info: &PluginInfo, config: &InsertConfig) {
    let preset = config.preset.as_deref().and_then(|name| info.preset(name));
    for (i, p) in info.params.iter().enumerate() {
        if p.meter {
            continue;
        }
        let from_preset = preset
            .and_then(|pr| pr.values.iter().find(|(id, _)| *id == p.id))
            .map(|(_, v)| *v);
        let value = config
            .params
            .get(p.id)
            .copied()
            .or(from_preset)
            .unwrap_or(p.default);
        shared.params.set(i, value);
    }
    shared.bypass.store(config.bypass, Ordering::Relaxed);
}

pub struct Insert {
    pub id: String,
    pub effect: String,
    pub info: &'static PluginInfo,
    pub key_group: Option<usize>,
    key: Vec<f32>,
    plugin: Box<dyn Plugin>,
    pub shared: Arc<InsertShared>,
    pub latency: usize,
    /// The dry signal, delayed by the latency, per channel: what bypass fades to.
    dry: Vec<DelayLine>,
    dry_block: Vec<f32>,
    mix: f32,
    step: f32,
    sample_rate: f32,
}

pub struct Chain {
    pub inserts: Vec<Insert>,
    channels: usize,
    stride: usize,
}

impl Chain {
    pub fn new(
        configs: &[InsertConfig],
        sample_rate: f32,
        max_block: usize,
        channels: usize,
    ) -> Result<Self, String> {
        let mut inserts = Vec::with_capacity(configs.len());
        for config in configs {
            let (mut plugin, shared) = builtin(config)?;
            let key_group = config.key_group.map(usize::from);
            if key_group.is_some() && !plugin.use_key(2) {
                return Err(format!("\"{}\" can't be keyed from a group", config.effect));
            }
            plugin.prepare(sample_rate, max_block, channels);
            settle(plugin.as_mut(), &shared.params, max_block, channels);
            let latency = plugin.latency() as usize;
            let bypassed = shared.bypass.load(Ordering::Relaxed);
            inserts.push(Insert {
                id: config.id.clone(),
                effect: config.effect.clone(),
                info: plugin.info(),
                key_group,
                key: if key_group.is_some() {
                    vec![0.0; 2 * max_block]
                } else {
                    Vec::new()
                },
                plugin,
                shared,
                latency,
                dry: (0..channels).map(|_| DelayLine::new(latency + 1)).collect(),
                dry_block: vec![0.0; channels * max_block],
                mix: if bypassed { 0.0 } else { 1.0 },
                step: 1.0 / (FADE_SECONDS * sample_rate),
                sample_rate,
            });
        }
        Ok(Self {
            inserts,
            channels,
            stride: max_block,
        })
    }

    /// Samples of delay the chain adds.
    pub fn latency(&self) -> usize {
        self.inserts.iter().map(|i| i.latency).sum()
    }

    pub fn is_empty(&self) -> bool {
        self.inserts.is_empty()
    }

    /// Runs the chain in place over planar `data` (`channels` runs of the chain's stride). `keys` holds every
    /// group's previous block (planar stereo, `key_stride` per channel) for inserts keyed from a group; `after(k,
    /// data)` sees the signal after insert `k` (probes). Allocation-free.
    pub fn process(
        &mut self,
        data: &mut [f32],
        frames: usize,
        keys: &[f32],
        key_stride: usize,
        mut after: impl FnMut(usize, &[f32]),
    ) {
        let (channels, stride) = (self.channels, self.stride);
        for (k, insert) in self.inserts.iter_mut().enumerate() {
            let bypass = insert.shared.bypass.load(Ordering::Relaxed);
            let target = if bypass { 0.0 } else { 1.0 };
            let (from, steady) = (insert.mix, insert.mix == target);
            for c in 0..channels {
                let input = &data[c * stride..c * stride + frames];
                let dry = &mut insert.dry_block[c * stride..c * stride + frames];
                for (d, &x) in dry.iter_mut().zip(input) {
                    insert.dry[c].write(x);
                    *d = if insert.latency == 0 {
                        x
                    } else {
                        insert.dry[c].read(insert.latency + 1)
                    };
                }
            }
            if steady && bypass {
                for c in 0..channels {
                    data[c * stride..c * stride + frames]
                        .copy_from_slice(&insert.dry_block[c * stride..c * stride + frames]);
                }
                insert.shared.record_cpu(0.0);
                after(k, data);
                continue;
            }
            let started = Instant::now();
            {
                let mut block = AudioBlock::new(data, stride, frames, channels);
                match insert.key_group {
                    Some(g) if keys.len() >= (g + 1) * 2 * key_stride && key_stride >= frames => {
                        for c in 0..2 {
                            let from = (2 * g + c) * key_stride;
                            insert.key[c * stride..c * stride + frames]
                                .copy_from_slice(&keys[from..from + frames]);
                        }
                        let key = AudioBlock::new(&mut insert.key, stride, frames, 2);
                        insert
                            .plugin
                            .process_keyed(&mut block, &key, &insert.shared.params);
                    }
                    _ => insert.plugin.process(&mut block, &insert.shared.params),
                }
            }
            let seconds = started.elapsed().as_secs_f32();
            insert
                .shared
                .record_cpu(seconds * insert.sample_rate / frames.max(1) as f32 * 100.0);
            if !steady {
                let step = insert.step * frames as f32;
                let to = if (target - from).abs() <= step {
                    target
                } else {
                    from + step.copysign(target - from)
                };
                for c in 0..channels {
                    let wet = &mut data[c * stride..c * stride + frames];
                    let dry = &insert.dry_block[c * stride..c * stride + frames];
                    for (i, (w, d)) in wet.iter_mut().zip(dry).enumerate() {
                        let m = from + (to - from) * (i + 1) as f32 / frames as f32;
                        *w = m * *w + (1.0 - m) * d;
                    }
                }
                insert.mix = to;
            }
            let mut peak = 0.0f32;
            for c in 0..channels {
                peak = data[c * stride..c * stride + frames]
                    .iter()
                    .fold(peak, |m, x| m.max(x.abs()));
            }
            super::store_max(&insert.shared.peak_out, peak);
            after(k, data);
        }
    }
}

/// Runs one silent block so the effect takes its parameters (a lookahead sets its latency), then clears it.
fn settle(plugin: &mut dyn Plugin, params: &Params, max_block: usize, channels: usize) {
    let mut silence = vec![0.0f32; max_block * channels];
    plugin.process(
        &mut AudioBlock::new(&mut silence, max_block, max_block, channels),
        params,
    );
    plugin.reset();
}
