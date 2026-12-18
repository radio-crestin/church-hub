//! How much of each buffer the processor needs on this machine, with an XR18's 18 channels each way, 8 stereo
//! slots of two-effect chains and passthrough on the rest (release build for real numbers):
//!
//!   cargo test -p church-hub-hostfx --release --test cpu -- --ignored --nocapture

use church_hub_hostfx::io::{Block, Node};
use church_hub_hostfx::plugin::{self, Params};
use church_hub_hostfx::processor::{Command, Effect, EffectShared, Processor, Slot, SlotKind, SlotShared};
use std::sync::Arc;
use std::time::Instant;

#[test]
#[ignore = "a measurement, not a check"]
fn processor_load_at_64_samples() {
    let (rate, block, channels) = (48_000.0f32, 64usize, 18usize);
    let (mut processor, mut handle) = Processor::new(channels, channels, block, rate);
    for s in 0..8u64 {
        let chain = (0..2u64)
            .map(|e| {
                let effect = plugin::create("gain").unwrap();
                let shared = Arc::new(EffectShared::new(Params::new(effect.info().params), false));
                Effect::new(10 * s + e, effect, shared, 2, rate, block, false)
            })
            .collect();
        let pair = [2 * s as usize, 2 * s as usize + 1];
        handle.send(Command::Add(Slot::new(s + 1, SlotKind::Insert, Arc::new(SlotShared::new(false)), chain, &pair, &pair, rate, block))).unwrap();
    }
    handle.send(Command::Passthrough(vec![(16, 16), (17, 17)].into_boxed_slice())).unwrap();
    let input: Vec<Vec<f32>> = (0..channels).map(|c| (0..block).map(|i| ((c * block + i) as f32 * 0.01).sin()).collect()).collect();
    let mut output: Vec<Vec<f32>> = vec![vec![0.0; block]; channels];
    let ins: Vec<&[f32]> = input.iter().map(Vec::as_slice).collect();
    let mut outs: Vec<&mut [f32]> = output.iter_mut().map(Vec::as_mut_slice).collect();
    let mut run = |n: usize| {
        for _ in 0..n {
            let mut b = Block { input: &ins, output: &mut outs, frames: block, sample_rate: rate as u32, position: 0 };
            processor.process(&mut b);
        }
    };
    run(1000);
    let blocks = 200_000;
    let started = Instant::now();
    run(blocks);
    let per_block = started.elapsed().as_secs_f64() / blocks as f64;
    let period = block as f64 / rate as f64;
    println!(
        "{:.2} µs per {block}-sample block of {channels}×{channels} with 8 stereo two-effect slots: {:.2}% of the {:.2} ms period",
        per_block * 1e6,
        per_block / period * 100.0,
        period * 1e3
    );
}
