//! The backup leg: the backup USB inputs (a room or ambient pair, mono to both sides) levelled to the broadcast
//! target and limited at −1 dBTP, delayed to line up with the mix so a switch keeps the timing. With no backup
//! inputs it is silence: the stream keeps its time while the mix is missing.

use super::super::config::InsertConfig;
use super::super::graph::chain::Chain;
use church_hub_hostfx::dsp::DelayLine;
use std::collections::BTreeMap;

const MAX_ALIGN_S: f32 = 1.0;

pub struct BackupLeg {
    inputs: usize,
    chain: Chain,
    lines: [DelayLine; 2],
    planar: Vec<f32>,
    out: Vec<f32>,
    block: usize,
}

impl BackupLeg {
    pub fn new(
        inputs: usize,
        target_lufs: f32,
        sample_rate: f32,
        block: usize,
    ) -> Result<Self, String> {
        let inserts = [
            InsertConfig {
                id: "leveler".into(),
                effect: "loudness-leveler".into(),
                preset: Some("Broadcast −16".into()),
                params: BTreeMap::from([("target".to_string(), target_lufs)]),
                ..Default::default()
            },
            InsertConfig {
                id: "limiter".into(),
                effect: "ss-limiter".into(),
                preset: Some("Broadcast −1 dBTP".into()),
                ..Default::default()
            },
        ];
        let max = (MAX_ALIGN_S * sample_rate) as usize;
        Ok(Self {
            inputs,
            chain: Chain::new(&inserts, sample_rate, block, 2)?,
            lines: [DelayLine::new(max), DelayLine::new(max)],
            planar: vec![0.0; 2 * block],
            out: vec![0.0; 2 * block],
            block,
        })
    }

    /// One block of the backup inputs (interleaved, `inputs` wide) to stereo interleaved, `align` frames late
    /// counting the leg's own latency. Allocation-free.
    pub fn process(&mut self, input: &[f32], align: usize) -> &[f32] {
        let block = self.block;
        if self.inputs == 0 {
            self.out.fill(0.0);
            return &self.out;
        }
        let scale = 1.0 / self.inputs as f32;
        for f in 0..block {
            let frame = &input[f * self.inputs..(f + 1) * self.inputs];
            let mono = frame.iter().sum::<f32>() * scale;
            self.planar[f] = mono;
            self.planar[block + f] = mono;
        }
        self.chain
            .process(&mut self.planar, block, &[], 0, |_, _| {});
        let delay = align
            .saturating_sub(self.chain.latency())
            .min(self.lines[0].capacity());
        for f in 0..block {
            for (c, line) in self.lines.iter_mut().enumerate() {
                line.write(self.planar[c * block + f]);
                self.out[2 * f + c] = if delay == 0 {
                    self.planar[c * block + f]
                } else {
                    line.read(delay + 1)
                };
            }
        }
        &self.out
    }
}
