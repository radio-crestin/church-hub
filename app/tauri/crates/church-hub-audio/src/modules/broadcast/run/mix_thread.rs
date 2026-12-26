//! The broadcast mix thread: reads every input of the card from its tap (the audio callback only copies them
//! there), mixes 10 ms blocks, and hands each finished block to the output thread. Between blocks it takes the
//! control side's commands, and every 50 ms it publishes the levels (and sends them as `broadcast.meters` while
//! someone watches). It never touches a card or the console, and only the master card paces it: the others' sound is
//! there in time or it is silence (`inputs`).

use super::super::graph::Graph;
use super::super::offline::playback::Playback;
use super::super::output::mix_queue::MixBlock;
use super::commands::{Command, Garbage};
use super::inputs::Inputs;
use super::listen::Listen;
use super::next::Next;
use super::shared::{ChannelLevels, Levels, Shared};
use crate::out::Out;
use audio_io::{TapCounters, TapReader};
use serde_json::json;
use std::sync::atomic::Ordering;
use std::sync::mpsc::{Receiver, Sender};
use std::sync::Arc;
use std::time::{Duration, Instant};

/// 10 ms at 48 kHz.
pub const BLOCK: usize = 480;
/// Blocks between level publications (50 ms).
const PUBLISH_EVERY: u64 = 5;

pub struct MixThread {
    pub graph: Box<Graph>,
    pub reader: TapReader,
    pub inputs: Inputs,
    pub commands: Receiver<Command>,
    pub garbage: Sender<Garbage>,
    pub shared: Arc<Shared>,
    pub out: Out,
}

pub fn spawn(mix: MixThread) -> Result<std::thread::JoinHandle<()>, String> {
    std::thread::Builder::new()
        .name("broadcast mix".into())
        .spawn(move || {
            let shared = mix.shared.clone();
            let out = mix.out.clone();
            let ran = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| run(mix)));
            if ran.is_err() {
                log::error!("broadcast: the mix thread panicked");
                shared.stop.store(true, Ordering::Relaxed);
                out.event(
                    "broadcast.state",
                    json!({ "running": false, "problem": "mixFailed" }),
                );
            }
        })
        .map_err(|e| format!("No broadcast mix thread: {e}"))
}

struct State {
    graph: Box<Graph>,
    /// Takes over with the next block.
    next: Option<Box<Next>>,
    inputs: Inputs,
    listen: Option<Box<Listen>>,
    playback: Option<Box<Playback>>,
    output: Option<rtrb::Producer<MixBlock>>,
    garbage: Sender<Garbage>,
}

fn run(mix: MixThread) {
    let MixThread {
        graph,
        mut reader,
        inputs,
        commands,
        garbage,
        shared,
        out,
    } = mix;
    let counters: TapCounters = reader.counters();
    // The master card's: a graph swapped in may take more extra cards, never another master.
    let width = inputs.layout().master;
    let block_seconds = BLOCK as f32 / graph.sample_rate;
    let mut state = State {
        graph,
        next: None,
        inputs,
        listen: None,
        playback: None,
        output: None,
        garbage,
    };
    let mut pending: Vec<f32> = Vec::with_capacity(BLOCK * width * 8);
    let mut blocks = 0u64;
    let mut levels = Levels::default();
    while !shared.stop.load(Ordering::Relaxed) {
        // What comes after a new graph is meant for it: it waits until that one runs.
        while state.next.is_none() {
            let Ok(command) = commands.try_recv() else {
                break;
            };
            apply(&mut state, command);
        }
        reader.read_into(&mut pending);
        if pending.len() < BLOCK * width {
            std::thread::sleep(Duration::from_millis(1));
            continue;
        }
        let whole = pending.len() / (BLOCK * width);
        let read = reader.position().unwrap_or_default();
        let first = read - (pending.len() / width) as u64;
        for b in 0..whole {
            let started = Instant::now();
            let master = &pending[b * BLOCK * width..(b + 1) * BLOCK * width];
            let position = first + (b * BLOCK) as u64;
            let stride = state.inputs.layout().stride();
            let input = state.inputs.next(master, position);
            if let Some(listen) = state.listen.as_mut() {
                listen.push(input, stride);
            }
            if let Some(play) = state.playback.as_mut() {
                play.fill(&mut state.graph, BLOCK);
            }
            if state.next.is_some() {
                state.graph.leave();
            }
            state.graph.process(input, stride, BLOCK);
            if let Some(mut next) = state.next.take() {
                next.take_over(&mut state.graph, &mut state.inputs);
                if let Some(listen) = state.listen.as_mut() {
                    listen.place(state.inputs.layout());
                }
                let _ = state.garbage.send(Garbage::Swapped(next));
            }
            let block = state.graph.output(BLOCK);
            if let Some(queue) = state.output.as_mut() {
                // Full: the output is far behind, and has the backup.
                let _ = queue.push(MixBlock::new(position, block));
            }
            let percent = started.elapsed().as_secs_f32() / block_seconds * 100.0;
            shared.record_cpu(percent);
            if percent > 100.0 {
                shared.slow_blocks.fetch_add(1, Ordering::Relaxed);
            }
            blocks += 1;
            shared.blocks.store(blocks, Ordering::Relaxed);
            finish_playback(&mut state, &shared, &out);
            if blocks.is_multiple_of(PUBLISH_EVERY) {
                publish(
                    &mut state.graph,
                    &mut levels,
                    &shared,
                    &out,
                    counters.dropped_frames(),
                );
            }
        }
        pending.drain(..whole * BLOCK * width);
    }
}

fn apply(state: &mut State, command: Command) {
    let graph = &mut state.graph;
    match command {
        Command::Swap(next) => state.next = Some(next),
        Command::Card(key, reader) => {
            if let Some(old) = state.inputs.set_feed(key, reader) {
                let _ = state.garbage.send(Garbage::Card(old));
            }
        }
        Command::Clock(clock) => {
            if let Some(old) = std::mem::replace(&mut state.inputs.clock, clock) {
                let _ = state.garbage.send(Garbage::Clock(old));
            }
        }
        Command::Listen(mut listen) => {
            if let Some(listen) = listen.as_mut() {
                listen.place(state.inputs.layout());
            }
            if let Some(old) = std::mem::replace(&mut state.listen, listen) {
                let _ = state.garbage.send(Garbage::Listen(old));
            }
        }
        Command::Strip(c, params) => graph.set_strip(c, &params),
        Command::BusFader(node, db) => graph.set_bus_fader(node, db),
        Command::Open(c, open) => graph.set_open(c, open),
        Command::Solo(node, on) => graph.set_solo(node, on),
        Command::SoloClear => graph.clear_solo(),
        Command::SoloAfl(afl) => graph.set_solo_afl(afl),
        Command::AddProbe(probe) => {
            if let Err(probe) = graph.add_probe(probe) {
                let _ = state.garbage.send(Garbage::Probe(probe));
            }
        }
        Command::RemoveProbe(key) => {
            if let Some(probe) = graph.remove_probe(key) {
                let _ = state.garbage.send(Garbage::Probe(probe));
            }
        }
        Command::Play(play) => {
            if let Some(old) = state.playback.replace(play) {
                old.release(graph);
                let _ = state.garbage.send(Garbage::Playback(old));
            }
        }
        Command::PlayStop => {
            if let Some(old) = state.playback.take() {
                old.release(graph);
                let _ = state.garbage.send(Garbage::Playback(old));
            }
        }
        Command::Output(queue) => {
            if let Some(old) = std::mem::replace(&mut state.output, queue) {
                let _ = state.garbage.send(Garbage::Output(old));
            }
        }
    }
}

/// A playback played out gives its channels back and goes to the control side, which says it ended.
fn finish_playback(state: &mut State, shared: &Shared, out: &Out) {
    let Some(play) = state.playback.as_ref() else {
        shared.play_length.store(0, Ordering::Relaxed);
        return;
    };
    shared.play_position.store(play.position, Ordering::Relaxed);
    shared.play_length.store(play.length, Ordering::Relaxed);
    if play.done() {
        let play = state.playback.take().expect("checked above");
        play.release(&mut state.graph);
        out.event(
            "broadcast.playEnded",
            json!({ "reason": "end", "name": play.name }),
        );
        let _ = state.garbage.send(Garbage::Playback(play));
        shared.play_length.store(0, Ordering::Relaxed);
    }
}

/// Every 50 ms: the levels for the status (always) and the meters event (while someone watches).
fn publish(graph: &mut Graph, levels: &mut Levels, shared: &Shared, out: &Out, dropped: u64) {
    levels
        .channels
        .resize(graph.channels(), ChannelLevels::default());
    for (c, level) in levels.channels.iter_mut().enumerate() {
        if let Some((peak_in, peak_out, power_in, on_air)) = graph.take_channel_levels(c) {
            *level = ChannelLevels {
                peak_in,
                peak_out,
                power_in,
                on_air,
            };
        }
    }
    levels.groups = (0..graph.groups.len())
        .filter_map(|g| graph.take_bus_peaks(super::super::node::Node::Group { index: g as u8 }))
        .collect();
    levels.fx = (0..graph.fx.len())
        .filter_map(|f| graph.take_bus_peaks(super::super::node::Node::Fx { index: f as u8 }))
        .collect();
    levels.master = graph
        .take_bus_peaks(super::super::node::Node::Master)
        .unwrap_or_default();
    levels.seq += 1;
    shared.dropped_frames.store(dropped, Ordering::Relaxed);
    *shared.levels.lock().expect("levels lock") = levels.clone();
    if shared.meters_on.load(Ordering::Relaxed) {
        out.event(
            "broadcast.meters",
            super::super::measure::frame::meters_event(graph, levels, &shared.loudness(), dropped),
        );
    }
}
