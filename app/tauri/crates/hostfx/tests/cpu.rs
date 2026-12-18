//! How much of each buffer the processor needs on this machine, with an XR18's 18 channels each
//! way, 8 stereo gain slots and passthrough on the rest (release build for real numbers):
//!
//!   cargo test -p audio-engine --release --test cpu -- --ignored --nocapture

use audio_engine::plugin::{self, Params};
use audio_engine::processor::{Command, Processor, Slot, SlotKind, SlotShared};
use std::sync::Arc;
use std::time::Instant;

#[test]
#[ignore = "a measurement, not a check"]
fn processor_load_at_64_samples() {
    let (rate, block, channels) = (48_000.0f32, 64usize, 18usize);
    let (mut processor, mut handle) = Processor::new(channels, channels, block, rate);
    for s in 0..8 {
        let effect = plugin::create("gain").unwrap();
        let shared = Arc::new(SlotShared::new(Params::new(effect.info().params)));
        let pair = [2 * s, 2 * s + 1];
        handle.send(Command::Add(Slot::new(s as u64 + 1, SlotKind::Insert, effect, shared, &pair, &pair, rate, block))).unwrap();
    }
    handle.send(Command::Passthrough(vec![(16, 16), (17, 17)].into_boxed_slice())).unwrap();
    let input: Vec<f32> = (0..block * channels).map(|i| (i as f32 * 0.01).sin()).collect();
    let mut output = vec![0.0; block * channels];
    for _ in 0..1000 {
        processor.process(&input, &mut output);
    }
    let blocks = 200_000;
    let started = Instant::now();
    for _ in 0..blocks {
        processor.process(&input, &mut output);
    }
    let per_block = started.elapsed().as_secs_f64() / blocks as f64;
    let period = block as f64 / rate as f64;
    println!(
        "{:.2} µs per {block}-sample block of {channels}×{channels} with 8 stereo slots: {:.2}% of the {:.2} ms period",
        per_block * 1e6,
        per_block / period * 100.0,
        period * 1e3
    );
}
