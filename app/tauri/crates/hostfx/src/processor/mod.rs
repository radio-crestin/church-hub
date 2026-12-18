//! The audio thread's side of the engine: the FX slots, run on every block of the console's USB audio, as one
//! node on the device's shared stream.
//!
//! The control side never touches this state directly. It builds a slot or an effect (allocating and
//! preparing its plug-in), then moves it to the audio thread over a lock-free queue; removed slots, effects and
//! finished pings come back over another queue, so nothing is freed on the audio thread either. Slots fade in
//! and out (5 ms), and every bypass crossfades, so changing the graph doesn't click.
//!
//! Besides the slots: passthrough routes (the rest of an X32 card block of 8 an insert moved to USB), taps
//! (copies of inputs for a reader, such as the broadcast) and the latency ping.

mod effect;
mod job;
mod level;
mod planar;
mod slot;
mod tap;
#[cfg(test)]
mod tests;

pub use effect::{Effect, EffectShared};
pub use job::PingJob;
pub use slot::{Slot, SlotKind, SlotShared, MAX_CHAIN};
pub use tap::{Tap, TapShared};

use crate::io::{Block, Node};
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use planar::Planar;
use slot::CHAIN_CAPACITY;

pub const MAX_SLOTS: usize = 64;
pub const MAX_TAPS: usize = 16;
const COMMAND_CAPACITY: usize = 64;
/// Every command returns at most one item, and the control side empties this queue before sending; leaving
/// effects add one each.
const GARBAGE_CAPACITY: usize = COMMAND_CAPACITY + MAX_SLOTS * (1 + CHAIN_CAPACITY) + MAX_TAPS + 8;
/// Commands applied per block at most, so a burst of changes can't stretch one block.
const COMMANDS_PER_BLOCK: usize = 16;

/// A slot's new chain, in order: the effects it keeps (by key) and new ones, built off the audio thread.
/// Effects left out fade out where they were and come back to be freed.
pub struct ChainChange {
    pub order: Box<[u64]>,
    #[allow(clippy::vec_box)]
    pub added: Vec<Box<Effect>>,
    /// An empty chain with room for `CHAIN_CAPACITY`: it becomes the slot's, and the slot's old one comes back in it.
    #[allow(clippy::vec_box)]
    spare: Vec<Box<Effect>>,
}

impl ChainChange {
    #[allow(clippy::vec_box)]
    pub fn new(order: Box<[u64]>, added: Vec<Box<Effect>>) -> Box<Self> {
        Box::new(Self { order, added, spare: Vec::with_capacity(CHAIN_CAPACITY) })
    }
}

pub enum Command {
    Add(Box<Slot>),
    /// Fades the slot out, then sends it back.
    Remove(u64),
    /// A slot's chain changes: (slot key, the change).
    SetChain(u64, Box<ChainChange>),
    AddTap(Box<Tap>),
    RemoveTap(u64),
    /// Device channels copied from input to output unchanged: (input, output), 0-based.
    Passthrough(Box<[(usize, usize)]>),
    Ping(Box<PingJob>),
}

/// What comes back from the audio thread, to be dropped (or read) on the control side.
pub enum Garbage {
    Slot(Box<Slot>),
    Effect(Box<Effect>),
    Chain(Box<ChainChange>),
    Tap(Box<Tap>),
    Passthrough(Box<[(usize, usize)]>),
    Ping(Box<PingJob>),
    /// A slot that didn't fit (more than MAX_SLOTS, or channels the stream doesn't have).
    Rejected(Box<Slot>),
}

pub struct Processor {
    in_channels: usize,
    out_channels: usize,
    max_block: usize,
    // Boxed so a slot moves to and from the audio thread without copying or allocating.
    #[allow(clippy::vec_box)]
    slots: Vec<Box<Slot>>,
    passthrough: Box<[(usize, usize)]>,
    #[allow(clippy::vec_box)]
    taps: Vec<Box<Tap>>,
    ping: Option<Box<PingJob>>,
    input: Planar,
    output: Planar,
    commands: rtrb::Consumer<Command>,
    garbage: rtrb::Producer<Garbage>,
    /// Set once a block panicked: it adds nothing to the stream from then on.
    failed: Arc<AtomicBool>,
}

/// The control side's end of a processor's queues.
pub struct ProcessorHandle {
    commands: rtrb::Producer<Command>,
    garbage: rtrb::Consumer<Garbage>,
    failed: Arc<AtomicBool>,
    pub sample_rate: f32,
    pub max_block: usize,
}

impl Processor {
    /// A processor for up to `in_channels` / `out_channels` (a stream's channels past those are left alone),
    /// processing at most `max_block` frames at once (a longer block runs in parts).
    pub fn new(in_channels: usize, out_channels: usize, max_block: usize, sample_rate: f32) -> (Self, ProcessorHandle) {
        let (command_tx, command_rx) = rtrb::RingBuffer::new(COMMAND_CAPACITY);
        let (garbage_tx, garbage_rx) = rtrb::RingBuffer::new(GARBAGE_CAPACITY);
        let failed = Arc::new(AtomicBool::new(false));
        let processor = Self {
            in_channels,
            out_channels,
            max_block,
            slots: Vec::with_capacity(MAX_SLOTS),
            passthrough: Box::new([]),
            taps: Vec::with_capacity(MAX_TAPS),
            ping: None,
            input: Planar::new(in_channels, max_block),
            output: Planar::new(out_channels, max_block),
            commands: command_rx,
            garbage: garbage_tx,
            failed: failed.clone(),
        };
        (processor, ProcessorHandle { commands: command_tx, garbage: garbage_rx, failed, sample_rate, max_block })
    }

    /// Runs one part of a block: `frames` from `offset`. Audio thread: no allocation, locks or system calls.
    fn process_part(&mut self, block: &mut Block, offset: usize, frames: usize) {
        self.apply_commands();

        for (c, channel) in block.input.iter().take(self.in_channels).enumerate() {
            self.input.channel_mut(c, frames).copy_from_slice(&channel[offset..offset + frames]);
        }
        let outs = self.out_channels.min(block.output.len());
        for c in 0..outs {
            self.output.channel_mut(c, frames).fill(0.0);
        }
        for tap in self.taps.iter_mut() {
            tap.write(&self.input, frames);
        }
        for &(from, to) in self.passthrough.iter() {
            let (source, destination) = (from * self.input.stride, to * self.output.stride);
            for i in 0..frames {
                self.output.data[destination + i] += self.input.data[source + i];
            }
        }
        for slot in self.slots.iter_mut() {
            slot.start(&self.input, frames);
        }
        let garbage = &mut self.garbage;
        for slot in self.slots.iter_mut() {
            slot.process(&self.input, &mut self.output, frames, &mut |effect| discard(garbage, Garbage::Effect(effect)));
        }
        let silence_others = self.run_ping(frames);
        // The last guard before the console: each effect's output is clean already, but a device input or a dry
        // path could still carry a NaN.
        for c in 0..outs {
            level::sanitize(self.output.channel_mut(c, frames));
        }

        for (c, channel) in block.output.iter_mut().enumerate() {
            let out = &mut channel[offset..offset + frames];
            if silence_others {
                out.fill(0.0);
            }
            if c < outs {
                for (o, s) in out.iter_mut().zip(self.output.channel(c, frames)) {
                    *o += s;
                }
            }
        }

        let mut i = 0;
        while i < self.slots.len() {
            if self.slots[i].faded_out() {
                let slot = self.slots.swap_remove(i);
                self.discard(Garbage::Slot(slot));
            } else {
                i += 1;
            }
        }
    }

    fn apply_commands(&mut self) {
        for _ in 0..COMMANDS_PER_BLOCK {
            let Ok(command) = self.commands.pop() else { return };
            match command {
                Command::Add(slot) => {
                    let fits = slot.inputs.iter().all(|&c| c < self.in_channels) && slot.outputs.iter().all(|&c| c < self.out_channels);
                    if self.slots.len() < MAX_SLOTS && fits {
                        self.slots.push(slot);
                    } else {
                        self.discard(Garbage::Rejected(slot));
                    }
                }
                Command::Remove(key) => {
                    for slot in self.slots.iter_mut().filter(|s| s.key == key) {
                        slot.removing = true;
                    }
                }
                Command::SetChain(key, change) => self.set_chain(key, change),
                Command::AddTap(tap) => {
                    if self.taps.len() < MAX_TAPS && tap.shared.channels.iter().all(|&c| c < self.in_channels) {
                        self.taps.push(tap);
                    } else {
                        self.discard(Garbage::Tap(tap));
                    }
                }
                Command::RemoveTap(key) => {
                    if let Some(i) = self.taps.iter().position(|t| t.key == key) {
                        let tap = self.taps.swap_remove(i);
                        self.discard(Garbage::Tap(tap));
                    }
                }
                Command::Passthrough(mut routes) => {
                    if routes.iter().all(|&(i, o)| i < self.in_channels && o < self.out_channels) {
                        std::mem::swap(&mut self.passthrough, &mut routes);
                    }
                    self.discard(Garbage::Passthrough(routes));
                }
                Command::Ping(job) => match self.ping.take() {
                    Some(running) => {
                        self.ping = Some(running);
                        self.discard(Garbage::Ping(job));
                    }
                    None if job.output.is_none_or(|c| c < self.out_channels) && job.inputs.iter().all(|&c| c < self.in_channels) => self.ping = Some(job),
                    None => self.discard(Garbage::Ping(job)),
                },
            }
        }
    }

    /// Puts the change's order in place: kept effects move over, new ones join (fading in), the ones left out
    /// stay where they were while they fade out. Nothing is allocated: the change brought the new chain's room.
    fn set_chain(&mut self, key: u64, mut change: Box<ChainChange>) {
        let Some(slot) = self.slots.iter_mut().find(|s| s.key == key && !s.removing) else {
            return self.discard(Garbage::Chain(change));
        };
        for (i, effect) in slot.chain.iter_mut().enumerate() {
            if !effect.leaving && !change.order.contains(&effect.key) {
                effect.leaving = true;
                effect.index = i;
            }
        }
        let mut next = std::mem::take(&mut change.spare);
        for &wanted in change.order.iter() {
            if let Some(at) = slot.chain.iter().position(|e| e.key == wanted && !e.leaving) {
                next.push(slot.chain.remove(at));
            } else if let Some(at) = change.added.iter().position(|e| e.key == wanted) {
                next.push(change.added.swap_remove(at));
            }
        }
        // What is left is leaving, in its old order.
        while !slot.chain.is_empty() {
            let effect = slot.chain.remove(0);
            if next.len() < next.capacity() {
                let at = effect.index.min(next.len());
                next.insert(at, effect);
            } else {
                discard(&mut self.garbage, Garbage::Effect(effect));
            }
        }
        std::mem::swap(&mut slot.chain, &mut next);
        change.spare = next;
        self.discard(Garbage::Chain(change));
    }

    /// While a play-and-record job runs, its signal is all that goes out (`silence_others`, returned): the
    /// console loops USB returns back to USB sends for a ping, so passthrough and other slots would feed back
    /// on themselves. A capture plays nothing and leaves the outputs alone.
    fn run_ping(&mut self, frames: usize) -> bool {
        let Some(job) = self.ping.as_mut() else { return false };
        let silence_others = job.silence_others;
        let start = job.position;
        let total = job.frames();
        if silence_others {
            let outs = self.out_channels;
            for c in 0..outs {
                self.output.channel_mut(c, frames).fill(0.0);
            }
        }
        if let Some(channel) = job.output {
            let out = self.output.channel_mut(channel, frames);
            for (i, sample) in out.iter_mut().enumerate() {
                *sample = job.signal.get(start + i).copied().unwrap_or(0.0);
            }
        }
        let room = total.saturating_sub(start).min(frames);
        let width = job.inputs.len();
        for (slot, &channel) in job.inputs.iter().enumerate() {
            let input = self.input.channel(channel, frames);
            for i in 0..room {
                job.capture[(start + i) * width + slot] = input[i];
            }
        }
        job.position += frames;
        if job.position >= total {
            let job = self.ping.take().expect("ping in flight");
            self.discard(Garbage::Ping(job));
        }
        silence_others
    }

    fn discard(&mut self, item: Garbage) {
        discard(&mut self.garbage, item);
    }
}

fn discard(garbage: &mut rtrb::Producer<Garbage>, item: Garbage) {
    if let Err(rtrb::PushError::Full(item)) = garbage.push(item) {
        // Never expected (the queue holds more than can be in flight): leaking beats freeing here.
        std::mem::forget(item);
    }
}

impl Node for Processor {
    /// A panic in an effect stays here: the stream it shares with the recorder, Listen and the rest plays on, and
    /// this processor adds nothing more (the engine puts a new one on the stream, `ProcessorHandle::failed`).
    fn process(&mut self, block: &mut Block) {
        if self.failed.load(Ordering::Relaxed) {
            return;
        }
        let run = catch_unwind(AssertUnwindSafe(|| {
            // One deadline for every hosted plug-in in this callback (see hosted::proxy).
            crate::hosted::proxy::start_block(block.frames, block.sample_rate);
            let mut done = 0;
            while done < block.frames {
                let n = (block.frames - done).min(self.max_block);
                self.process_part(block, done, n);
                done += n;
            }
        }));
        if run.is_err() {
            self.failed.store(true, Ordering::Relaxed);
        }
    }
}

impl ProcessorHandle {
    /// True once a block panicked: the processor stopped adding to the stream.
    pub fn failed(&self) -> bool {
        self.failed.load(Ordering::Relaxed)
    }

    /// Sends a command to the audio thread; fails when its queue is full (the audio thread stalled).
    pub fn send(&mut self, command: Command) -> Result<(), String> {
        self.commands.push(command).map_err(|_| "The audio engine isn't taking changes (its queue is full)".to_string())
    }

    /// What the audio thread gave back since the last call.
    pub fn collect(&mut self) -> Vec<Garbage> {
        let mut items = Vec::new();
        while let Ok(item) = self.garbage.pop() {
            items.push(item);
        }
        items
    }
}
