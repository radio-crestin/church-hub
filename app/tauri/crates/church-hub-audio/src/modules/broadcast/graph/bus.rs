//! A stereo bus (a group, an effects return or the master): its sum, its inserts, an alignment delay that lines
//! it up with the slowest bus, its fader, and its peaks.

use super::super::config::BusConfig;
use super::super::node::{Node, ProbePoint, Stage};
use super::chain::Chain;
use super::probe::{feed, Probe};
use super::strip::fader_gain;
use church_hub_hostfx::dsp::{coefficient, DelayLine};

pub struct Bus {
    pub name: String,
    pub chain: Chain,
    /// After the fader, before the Output probe: the master's safety limiter.
    pub tail: Option<Chain>,
    fader: f32,
    fader_now: f32,
    gain_coefficient: f32,
    align: usize,
    lines: [DelayLine; 2],
    pub peak: [f32; 2],
}

impl Bus {
    pub fn new(config: &BusConfig, sample_rate: f32, max_block: usize) -> Result<Self, String> {
        let chain = Chain::new(&config.inserts, sample_rate, max_block, 2)
            .map_err(|e| format!("{}: {e}", config.name))?;
        let fader = fader_gain(config.fader_db);
        let max = (super::strip::MAX_DELAY_SECONDS * sample_rate) as usize + 1;
        Ok(Self {
            name: config.name.clone(),
            chain,
            tail: None,
            fader,
            fader_now: fader,
            gain_coefficient: coefficient(0.003, sample_rate),
            align: 0,
            lines: [DelayLine::new(max), DelayLine::new(max)],
            peak: [0.0; 2],
        })
    }

    pub fn set_fader(&mut self, db_value: f32) {
        self.fader = fader_gain(db_value);
    }

    /// The extra delay that lines this bus up with the slowest one.
    pub fn set_alignment(&mut self, frames: usize) {
        self.align = frames.min(self.lines[0].capacity());
    }

    /// Runs the bus in place over planar stereo `data` (two runs of `stride`). Allocation-free.
    pub fn process(
        &mut self,
        node: Node,
        data: &mut [f32],
        stride: usize,
        frames: usize,
        keys: &[f32],
        probes: &mut [Box<Probe>],
    ) {
        feed(
            probes,
            ProbePoint {
                node,
                stage: Stage::Input,
            },
            data,
            stride,
            frames,
        );
        if !self.chain.is_empty() {
            self.chain.process(data, frames, keys, stride, |k, d| {
                feed(
                    probes,
                    ProbePoint {
                        node,
                        stage: Stage::After(k as u8),
                    },
                    d,
                    stride,
                    frames,
                )
            });
        }
        let (fader, coefficient) = (self.fader, self.gain_coefficient);
        let mut gain = self.fader_now;
        for c in 0..2 {
            gain = self.fader_now;
            let line = &mut self.lines[c];
            let mut peak = 0.0f32;
            for x in data[c * stride..c * stride + frames].iter_mut() {
                gain = fader + (gain - fader) * coefficient;
                let y = if self.align == 0 {
                    *x
                } else {
                    line.write(*x);
                    line.read(self.align + 1)
                };
                *x = y * gain;
                peak = peak.max(x.abs());
            }
            self.peak[c] = self.peak[c].max(peak);
        }
        self.fader_now = gain;
        if let Some(tail) = self.tail.as_mut() {
            tail.process(data, frames, &[], stride, |_, _| {});
        }
        feed(
            probes,
            ProbePoint {
                node,
                stage: Stage::Output,
            },
            data,
            stride,
            frames,
        );
    }
}
