use super::*;
use crate::plugin::{self, Params};
use std::sync::atomic::Ordering;
use std::sync::Arc;

const RATE: f32 = 48_000.0;

/// An effect `plugin` with key `key`, built for `channels`.
fn effect(key: u64, plugin: &str, channels: usize, fade_in: bool) -> (Box<Effect>, Arc<EffectShared>) {
    let p = plugin::create(plugin).unwrap();
    let shared = Arc::new(EffectShared::new(Params::new(p.info().params), false));
    (Effect::new(key, p, shared.clone(), channels, RATE, 64, fade_in), shared)
}

/// A slot running `plugins` in order (effect keys 100 × key + position).
fn chain_slot(key: u64, kind: SlotKind, plugins: &[&str], inputs: &[usize], outputs: &[usize]) -> (Box<Slot>, Arc<SlotShared>, Vec<Arc<EffectShared>>) {
    let channels = Slot::channels(inputs.len(), outputs.len());
    let (chain, shared): (Vec<_>, Vec<_>) = plugins.iter().enumerate().map(|(i, p)| effect(100 * key + i as u64, p, channels, false)).unzip();
    let slot_shared = Arc::new(SlotShared::new(false));
    (Slot::new(key, kind, slot_shared.clone(), chain, inputs, outputs, RATE, 64), slot_shared, shared)
}

fn slot(key: u64, kind: SlotKind, plugin: &str, inputs: &[usize], outputs: &[usize]) -> (Box<Slot>, Arc<SlotShared>, Arc<EffectShared>) {
    let (s, shared, mut effects) = chain_slot(key, kind, &[plugin], inputs, outputs);
    (s, shared, effects.remove(0))
}

/// One block of interleaved audio through the processor as a stream would hand it: planar, output silent.
fn process(processor: &mut Processor, ins: usize, outs: usize, input: &[f32], output: &mut [f32]) {
    let frames = output.len() / outs;
    let planar_in: Vec<Vec<f32>> = (0..ins).map(|c| (0..frames).map(|i| input[i * ins + c]).collect()).collect();
    let mut planar_out: Vec<Vec<f32>> = vec![vec![0.0; frames]; outs];
    {
        let in_refs: Vec<&[f32]> = planar_in.iter().map(Vec::as_slice).collect();
        let mut out_refs: Vec<&mut [f32]> = planar_out.iter_mut().map(Vec::as_mut_slice).collect();
        let mut block = Block { input: &in_refs, output: &mut out_refs, frames, sample_rate: RATE as u32, position: 0 };
        Node::process(processor, &mut block);
    }
    for (c, channel) in planar_out.iter().enumerate() {
        for (i, s) in channel.iter().enumerate() {
            output[i * outs + c] = *s;
        }
    }
}

/// Runs `blocks` blocks of 64 frames with input channel c carrying the constant c + 1.
fn run(processor: &mut Processor, ins: usize, outs: usize, blocks: usize) -> Vec<f32> {
    let input: Vec<f32> = (0..64 * ins).map(|i| (i % ins + 1) as f32).collect();
    let mut output = vec![0.0; 64 * outs];
    for _ in 0..blocks {
        process(processor, ins, outs, &input, &mut output);
    }
    output
}

fn channel(output: &[f32], outs: usize, c: usize) -> Vec<f32> {
    output.iter().skip(c).step_by(outs).copied().collect()
}

fn job(output: Option<usize>, inputs: &[usize], signal: Box<[f32]>, frames: usize) -> PingJob {
    PingJob { output, inputs: inputs.into(), signal, capture: vec![0.0; frames * inputs.len()].into_boxed_slice(), position: 0, silence_others: output.is_some() }
}

#[test]
fn a_send_slot_fades_in_and_then_carries_its_input_to_its_output() {
    let (mut processor, mut handle) = Processor::new(4, 4, 64, RATE);
    let (s, _, _) = slot(1, SlotKind::Send, "passthrough", &[1], &[2, 3]);
    handle.send(Command::Add(s)).unwrap();
    let first = run(&mut processor, 4, 4, 1);
    let left = channel(&first, 4, 2);
    assert_eq!(left[0], 0.0);
    assert!(left[63] > 0.0 && left[63] < 2.0, "fading in: {}", left[63]);
    let later = run(&mut processor, 4, 4, 10);
    assert_eq!(channel(&later, 4, 2), vec![2.0; 64]);
    assert_eq!(channel(&later, 4, 3), vec![2.0; 64], "mono in feeds both outputs");
    assert_eq!(channel(&later, 4, 1), vec![0.0; 64], "other outputs stay silent");
}

#[test]
fn bypassing_an_insert_passes_it_dry_and_a_send_goes_silent() {
    let (mut processor, mut handle) = Processor::new(2, 2, 64, RATE);
    let (insert, insert_shared, insert_gain) = slot(1, SlotKind::Insert, "gain", &[0], &[0]);
    let (send, send_shared, send_gain) = slot(2, SlotKind::Send, "gain", &[1], &[1]);
    insert_gain.params.set(0, -60.0);
    send_gain.params.set(0, -60.0);
    handle.send(Command::Add(insert)).unwrap();
    handle.send(Command::Add(send)).unwrap();
    let wet = run(&mut processor, 2, 2, 20);
    assert!(channel(&wet, 2, 0)[63].abs() < 0.01);
    insert_shared.bypass.store(true, Ordering::Relaxed);
    send_shared.bypass.store(true, Ordering::Relaxed);
    let bypassed = run(&mut processor, 2, 2, 20);
    assert_eq!(channel(&bypassed, 2, 0), vec![1.0; 64], "insert: dry");
    assert_eq!(channel(&bypassed, 2, 1), vec![0.0; 64], "send: silent");
}

#[test]
fn a_chain_runs_its_effects_in_order_and_each_bypass_crossfades() {
    let (mut processor, mut handle) = Processor::new(1, 1, 64, RATE);
    let (s, _, effects) = chain_slot(1, SlotKind::Insert, &["gain", "gain"], &[0], &[0]);
    effects[0].params.set(0, -6.0);
    effects[1].params.set(0, -6.0);
    handle.send(Command::Add(s)).unwrap();
    let both = run(&mut processor, 1, 1, 40);
    assert!((both[63] - 10f32.powf(-12.0 / 20.0)).abs() < 1e-3, "-6 dB twice: {}", both[63]);
    effects[1].bypass.store(true, Ordering::Relaxed);
    let fading = run(&mut processor, 1, 1, 1);
    assert!(fading[0] < fading[63], "crossfading to the first effect alone, not a jump");
    let one = run(&mut processor, 1, 1, 20);
    assert!((one[63] - 10f32.powf(-6.0 / 20.0)).abs() < 1e-3, "the second effect bypassed: {}", one[63]);
}

#[test]
fn a_chain_change_keeps_its_effects_fades_new_ones_in_and_old_ones_out() {
    let (mut processor, mut handle) = Processor::new(1, 1, 64, RATE);
    let (s, _, effects) = chain_slot(1, SlotKind::Insert, &["gain", "lookahead-test"], &[0], &[0]);
    effects[0].params.set(0, -6.0);
    handle.send(Command::Add(s)).unwrap();
    run(&mut processor, 1, 1, 40);

    // Keep the gain (100), drop the lookahead (101), add a second gain (7) at -6 dB.
    let (added, added_shared) = effect(7, "gain", 1, true);
    added_shared.params.set(0, -6.0);
    handle.send(Command::SetChain(1, ChainChange::new(vec![7, 100].into(), vec![added]))).unwrap();
    let fading = run(&mut processor, 1, 1, 1);
    assert!(fading.iter().all(|s| s.is_finite()));
    let settled = run(&mut processor, 1, 1, 40);
    assert!((settled[63] - 10f32.powf(-12.0 / 20.0)).abs() < 1e-3, "both gains: {}", settled[63]);
    let back = handle.collect();
    assert!(back.iter().any(|g| matches!(g, Garbage::Effect(e) if e.key == 101)), "the lookahead came back to be freed");
    assert!(back.iter().any(|g| matches!(g, Garbage::Chain(c) if c.added.is_empty())), "the old chain came back, the new effect used");
}

#[test]
fn a_removed_slot_fades_out_and_comes_back_to_be_freed() {
    let (mut processor, mut handle) = Processor::new(1, 1, 64, RATE);
    let (s, _, _) = slot(7, SlotKind::Send, "passthrough", &[0], &[0]);
    handle.send(Command::Add(s)).unwrap();
    run(&mut processor, 1, 1, 10);
    handle.send(Command::Remove(7)).unwrap();
    let fading = run(&mut processor, 1, 1, 1);
    assert!(fading[0] > 0.9 && fading[63] < 1.0);
    let silent = run(&mut processor, 1, 1, 10);
    assert_eq!(silent, vec![0.0; 64]);
    let garbage = handle.collect();
    assert!(matches!(garbage.as_slice(), [Garbage::Slot(s)] if s.key == 7));
}

#[test]
fn passthrough_routes_copy_channels_unchanged_and_slots_out_of_range_are_rejected() {
    let (mut processor, mut handle) = Processor::new(3, 3, 64, RATE);
    handle.send(Command::Passthrough(vec![(0, 0), (2, 1)].into_boxed_slice())).unwrap();
    let (s, _, _) = slot(1, SlotKind::Insert, "passthrough", &[5], &[5]);
    handle.send(Command::Add(s)).unwrap();
    let out = run(&mut processor, 3, 3, 1);
    assert_eq!(channel(&out, 3, 0), vec![1.0; 64]);
    assert_eq!(channel(&out, 3, 1), vec![3.0; 64]);
    assert_eq!(channel(&out, 3, 2), vec![0.0; 64]);
    let garbage = handle.collect();
    assert!(garbage.iter().any(|g| matches!(g, Garbage::Rejected(_))));
    assert!(garbage.iter().any(|g| matches!(g, Garbage::Passthrough(old) if old.is_empty())));
}

#[test]
fn a_block_longer_than_the_processors_runs_in_parts() {
    let (mut processor, mut handle) = Processor::new(1, 1, 64, RATE);
    handle.send(Command::Passthrough(vec![(0, 0)].into_boxed_slice())).unwrap();
    let input: Vec<f32> = (0..200).map(|i| i as f32).collect();
    let mut output = vec![0.0; 200];
    process(&mut processor, 1, 1, &input, &mut output);
    assert_eq!(output, input);
}

#[test]
fn a_ping_sends_its_burst_and_records_the_input_from_the_same_sample() {
    let (mut processor, mut handle) = Processor::new(1, 1, 64, RATE);
    let signal: Box<[f32]> = (0..100).map(|i| i as f32).collect();
    handle.send(Command::Ping(Box::new(job(Some(0), &[0], signal, 200)))).unwrap();
    // Feed the output straight back with a 10-sample delay, like a loop through the console.
    let mut line = vec![0.0f32; 10];
    let mut out = vec![0.0; 64];
    let mut input = vec![0.0; 64];
    for _ in 0..4 {
        process(&mut processor, 1, 1, &input, &mut out);
        let mut delayed: Vec<f32> = line.clone();
        delayed.extend_from_slice(&out);
        input.copy_from_slice(&delayed[..64]);
        line = delayed[64..].to_vec();
    }
    let garbage = handle.collect();
    let Some(Garbage::Ping(job)) = garbage.into_iter().next() else { panic!("no ping back") };
    // The block-wise feedback adds one block: capture[n] = signal[n - 64 - 10].
    assert_eq!(job.capture[74], 0.0);
    assert_eq!(job.capture[75], 1.0);
    assert_eq!(job.capture[173], 99.0);
}

#[test]
fn while_a_ping_runs_only_the_burst_goes_out() {
    let (mut processor, mut handle) = Processor::new(2, 2, 64, RATE);
    handle.send(Command::Passthrough(vec![(1, 1)].into_boxed_slice())).unwrap();
    run(&mut processor, 2, 2, 1);
    handle.send(Command::Ping(Box::new(job(Some(0), &[0], vec![0.25; 64].into(), 128)))).unwrap();
    let pinging = run(&mut processor, 2, 2, 1);
    assert_eq!(channel(&pinging, 2, 0), vec![0.25; 64]);
    assert_eq!(channel(&pinging, 2, 1), vec![0.0; 64], "passthrough paused");
    run(&mut processor, 2, 2, 1);
    assert_eq!(channel(&run(&mut processor, 2, 2, 1), 2, 1), vec![2.0; 64], "and back after it");
}

#[test]
fn the_audio_thread_never_allocates_or_frees() {
    let (mut processor, mut handle) = Processor::new(8, 8, 64, RATE);
    let planar_in: Vec<Vec<f32>> = vec![vec![0.5; 64]; 8];
    let mut planar_out: Vec<Vec<f32>> = vec![vec![0.0; 64]; 8];
    let (a, _, _) = chain_slot(1, SlotKind::Insert, &["gain", "lookahead-test"], &[0, 1], &[0, 1]);
    let (b, _, _) = slot(2, SlotKind::Send, "gain", &[2], &[2, 3]);
    handle.send(Command::Add(a)).unwrap();
    handle.send(Command::Add(b)).unwrap();
    let (added, _) = effect(9, "gain", 2, true);
    handle.send(Command::SetChain(1, ChainChange::new(vec![9, 100].into(), vec![added]))).unwrap();
    handle.send(Command::Passthrough(vec![(4, 4)].into_boxed_slice())).unwrap();
    handle.send(Command::Remove(2)).unwrap();
    handle.send(Command::Ping(Box::new(job(Some(7), &[7], vec![1.0; 32].into(), 128)))).unwrap();
    let tap = Arc::new(TapShared::new(vec![2, 3].into_boxed_slice()));
    handle.send(Command::AddTap(tap.install(9, 48_000, 0.001))).unwrap();
    let _reader = tap.take_reader().unwrap();
    let in_refs: Vec<&[f32]> = planar_in.iter().map(Vec::as_slice).collect();
    let mut out_refs: Vec<&mut [f32]> = planar_out.iter_mut().map(Vec::as_mut_slice).collect();
    assert_no_alloc::assert_no_alloc(|| {
        for _ in 0..50 {
            let mut block = Block { input: &in_refs, output: &mut out_refs, frames: 64, sample_rate: 48_000, position: 0 };
            Node::process(&mut processor, &mut block);
        }
    });
    drop(out_refs);
    let back = handle.collect();
    let count = |f: fn(&Garbage) -> bool| back.iter().filter(|g| f(g)).count();
    assert_eq!(count(|g| matches!(g, Garbage::Slot(_))), 1, "the removed slot");
    assert_eq!(count(|g| matches!(g, Garbage::Effect(_))), 1, "the effect left out of the chain");
    assert_eq!(count(|g| matches!(g, Garbage::Chain(_))), 1, "the old chain");
    assert_eq!(count(|g| matches!(g, Garbage::Passthrough(_))), 1);
    assert_eq!(count(|g| matches!(g, Garbage::Ping(_))), 1);
    assert!(tap.overruns.load(Ordering::Relaxed) > 0, "an unread tap drops blocks instead of waiting");
}

#[test]
fn a_tap_hands_its_channels_interleaved_to_the_reader() {
    let (mut processor, mut handle) = Processor::new(4, 4, 64, RATE);
    let tap = Arc::new(TapShared::new(vec![3, 1].into_boxed_slice()));
    handle.send(Command::AddTap(tap.install(1, 48_000, 0.5))).unwrap();
    let mut reader = tap.take_reader().expect("a ring to read");
    assert!(tap.take_reader().is_none(), "taken once");
    run(&mut processor, 4, 4, 3);
    assert_eq!(reader.slots(), 3 * 64 * 2);
    let chunk = reader.read_chunk(4).unwrap();
    let (a, _) = chunk.as_slices();
    assert_eq!(a, &[4.0, 2.0, 4.0, 2.0], "input 4 then input 2, frame by frame");
    chunk.commit_all();

    handle.send(Command::RemoveTap(1)).unwrap();
    run(&mut processor, 4, 4, 1);
    assert!(matches!(handle.collect().as_slice(), [Garbage::Tap(_)]));
    assert_eq!(reader.slots(), 3 * 64 * 2 - 4, "nothing more after removal");
}

#[test]
fn a_playrec_job_records_several_inputs_interleaved_from_the_same_sample() {
    let (mut processor, mut handle) = Processor::new(4, 4, 64, RATE);
    handle.send(Command::Ping(Box::new(job(Some(0), &[2, 0], vec![0.5; 64].into(), 64)))).unwrap();
    run(&mut processor, 4, 4, 1);
    let Some(Garbage::Ping(done)) = handle.collect().into_iter().next() else { panic!("no job back") };
    assert_eq!(done.frames(), 64);
    assert_eq!(&done.capture[..4], &[3.0, 1.0, 3.0, 1.0], "input 3 then input 1, frame by frame");
}

#[test]
fn a_capture_records_without_playing_anything_or_silencing_the_engine() {
    let (mut processor, mut handle) = Processor::new(4, 4, 64, RATE);
    handle.send(Command::Passthrough(vec![(1, 1)].into_boxed_slice())).unwrap();
    run(&mut processor, 4, 4, 2);
    handle.send(Command::Ping(Box::new(job(None, &[0], Box::new([]), 64)))).unwrap();
    let during = run(&mut processor, 4, 4, 1);
    assert_eq!(channel(&during, 4, 1), vec![2.0; 64], "Host FX and passthrough keep running");
    assert_eq!(channel(&during, 4, 0), vec![0.0; 64], "nothing is played");
    let Some(Garbage::Ping(done)) = handle.collect().into_iter().find(|g| matches!(g, Garbage::Ping(_))) else { panic!("no job back") };
    assert_eq!(&done.capture[..2], &[1.0, 1.0], "input 1 recorded");
}

#[test]
fn a_long_job_runs_over_many_blocks_and_comes_back_once() {
    let (mut processor, mut handle) = Processor::new(2, 2, 64, RATE);
    let signal: Box<[f32]> = (0..640).map(|i| i as f32 / 640.0).collect();
    handle.send(Command::Ping(Box::new(job(Some(0), &[0], signal, 640)))).unwrap();
    for block in 1..10 {
        run(&mut processor, 2, 2, 1);
        assert!(handle.collect().is_empty(), "still running after block {block}");
    }
    run(&mut processor, 2, 2, 1);
    let back: Vec<_> = handle.collect();
    assert_eq!(back.len(), 1, "exactly one job comes back");
    let Some(Garbage::Ping(done)) = back.into_iter().next() else { panic!("no job back") };
    assert_eq!(done.position, 640);
}

#[test]
fn a_job_or_a_tap_wider_than_the_interface_is_refused() {
    let (mut processor, mut handle) = Processor::new(2, 2, 64, RATE);
    handle.send(Command::Ping(Box::new(job(Some(0), &[5], vec![0.5; 64].into(), 64)))).unwrap();
    run(&mut processor, 2, 2, 1);
    assert!(matches!(handle.collect().as_slice(), [Garbage::Ping(_)]), "handed straight back");
    handle.send(Command::Ping(Box::new(job(Some(9), &[0], vec![0.5; 64].into(), 64)))).unwrap();
    run(&mut processor, 2, 2, 1);
    assert!(matches!(handle.collect().as_slice(), [Garbage::Ping(_)]));
    let tap = Arc::new(TapShared::new(vec![5].into_boxed_slice()));
    handle.send(Command::AddTap(tap.install(1, 48_000, 0.5))).unwrap();
    run(&mut processor, 2, 2, 1);
    assert!(matches!(handle.collect().as_slice(), [Garbage::Tap(_)]));
}

/// Emits NaN (and an infinity) until it is reset, counting the resets.
struct Poison {
    broken: bool,
    resets: Arc<std::sync::atomic::AtomicU32>,
}

static POISON: plugin::PluginInfo = plugin::PluginInfo { id: "poison", name: "Poison", category: "utility", description: "", tags: &[], notes: "", source: "", params: &[], presets: &[] };

impl plugin::Plugin for Poison {
    fn info(&self) -> &'static plugin::PluginInfo {
        &POISON
    }
    fn prepare(&mut self, _: f32, _: usize, _: usize) {}
    fn process(&mut self, audio: &mut plugin::AudioBlock, _: &Params) {
        if self.broken {
            for channel in audio.channels_mut() {
                channel[0] = f32::NAN;
                channel[1] = f32::INFINITY;
            }
        }
    }
    fn reset(&mut self) {
        self.broken = false;
        self.resets.fetch_add(1, Ordering::Relaxed);
    }
}

#[test]
fn an_effect_that_goes_nan_is_silenced_reset_and_reported() {
    let (mut processor, mut handle) = Processor::new(2, 2, 64, RATE);
    let resets = Arc::new(std::sync::atomic::AtomicU32::new(0));
    let shared = Arc::new(EffectShared::new(Params::new(&[]), false));
    let poison = Effect::new(7, Box::new(Poison { broken: true, resets: resets.clone() }), shared.clone(), 1, RATE, 64, false);
    let (gain, _) = effect(8, "gain", 1, false);
    let slot_shared = Arc::new(SlotShared::new(false));
    let s = Slot::new(1, SlotKind::Insert, slot_shared.clone(), vec![poison, gain], &[0], &[1], RATE, 64);
    handle.send(Command::Add(s)).unwrap();
    let mut outputs = Vec::new();
    for _ in 0..4 {
        outputs.extend(run(&mut processor, 2, 2, 1));
    }
    assert!(outputs.iter().all(|s| s.is_finite()), "nothing but finite samples reach the console");
    assert_eq!(resets.load(Ordering::Relaxed), 1, "the effect starts over once");
    assert_eq!(shared.take_faults(), 1, "the control side hears of it");
    assert_eq!(shared.take_faults(), 0);
    assert!(slot_shared.take_peaks().1.is_finite());
}

#[test]
fn a_nan_on_a_device_input_never_reaches_the_outputs() {
    let (mut processor, mut handle) = Processor::new(2, 2, 64, RATE);
    let (s, slot_shared, _) = slot(1, SlotKind::Insert, "passthrough", &[0], &[1]);
    handle.send(Command::Add(s)).unwrap();
    let mut input = vec![0.5f32; 128];
    input[10] = f32::NAN;
    let mut output = vec![0.0; 128];
    for _ in 0..4 {
        process(&mut processor, 2, 2, &input, &mut output);
        assert!(output.iter().all(|s| s.is_finite()));
    }
    let (peak_in, _) = slot_shared.take_peaks();
    assert_eq!(peak_in, level::NON_FINITE_PEAK, "the meter shows a broken input as over, not as silence");
}

#[test]
fn a_panicking_block_stays_in_the_processor_and_it_adds_nothing_after() {
    let (mut processor, handle) = Processor::new(2, 2, 64, RATE);
    // A block claiming more frames than its channels hold panics while it is read.
    let short = [0.5f32; 8];
    let ins: Vec<&[f32]> = vec![&short, &short];
    let (mut left, mut right) = (vec![0.0f32; 64], vec![0.0f32; 64]);
    let mut outs: Vec<&mut [f32]> = vec![&mut left, &mut right];
    let mut block = Block { input: &ins, output: &mut outs, frames: 64, sample_rate: RATE as u32, position: 0 };
    Node::process(&mut processor, &mut block);
    assert!(handle.failed(), "the panic is reported to the engine");

    // From then on it leaves the stream's output as it found it.
    let full = [0.5f32; 64];
    let ins: Vec<&[f32]> = vec![&full, &full];
    let (mut left, mut right) = (vec![0.25f32; 64], vec![0.25f32; 64]);
    let mut outs: Vec<&mut [f32]> = vec![&mut left, &mut right];
    let mut block = Block { input: &ins, output: &mut outs, frames: 64, sample_rate: RATE as u32, position: 0 };
    Node::process(&mut processor, &mut block);
    assert!(left.iter().chain(right.iter()).all(|&s| s == 0.25));
}
