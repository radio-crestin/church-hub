//! Runs an effect on a worker thread of its own, for effects that allocate or whose CPU comes in
//! bursts (WebRTC's AGC2, DeepFilterNet's model): the audio side only copies blocks into a
//! lock-free ring and takes processed ones out, so nothing the effect does can stall it.
//!
//! The effect is built on the worker thread and never leaves it, so it needn't be `Send` (DeepFilterNet's
//! model isn't): an offloaded effect implements `Effect`, which every `Plugin` does too.
//!
//! The worker processes fixed frames (`frame` samples); the output is delayed by a fixed amount
//! (the effect's own latency plus the hand-over, `latency`), so the mix can line it up. If the
//! worker is ever late, that block plays the dry signal delayed by the same amount (counted in
//! `late_blocks`), and the worker's late output is dropped when it arrives, so timing never drifts.

use crate::dsp::DelayLine;
use crate::plugin::{AudioBlock, Params, Plugin, PluginInfo};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::cell::Cell;
use std::time::{Duration, Instant};

thread_local! {
    static BLOCKING: Cell<bool> = const { Cell::new(false) };
}

/// On this thread, offloaded effects wait for their worker instead of playing dry: an offline
/// render runs faster than real time and must hear every block processed.
pub fn set_blocking(blocking: bool) {
    BLOCKING.with(|b| b.set(blocking));
}

/// What an offloaded effect does: a `Plugin` without the `Send` bound (it lives on its worker).
pub trait Effect {
    fn prepare(&mut self, sample_rate: f32, max_block: usize, channels: usize);
    fn latency(&self) -> u32;
    fn process(&mut self, audio: &mut AudioBlock, params: &Params);
    fn reset(&mut self);
    /// Whether the blocks come from an offline render (`set_blocking`), which waits for every one:
    /// an effect too slow for live use may still run there.
    fn set_offline(&mut self, _offline: bool) {}
}

impl<P: Plugin> Effect for P {
    fn prepare(&mut self, sample_rate: f32, max_block: usize, channels: usize) {
        Plugin::prepare(self, sample_rate, max_block, channels)
    }
    fn latency(&self) -> u32 {
        Plugin::latency(self)
    }
    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        Plugin::process(self, audio, params)
    }
    fn reset(&mut self) {
        Plugin::reset(self)
    }
}

struct Running {
    to_worker: rtrb::Producer<f32>,
    from_worker: rtrb::Consumer<f32>,
    thread: Option<JoinHandle<()>>,
    stop: Arc<AtomicBool>,
}

/// What the audio side and the worker share.
struct Shared {
    params: Params,
    reset: AtomicBool,
    /// The audio side renders offline (`set_blocking`).
    offline: AtomicBool,
    /// The worker's processing time for its last frame, nanoseconds.
    last_ns: AtomicU64,
    late_blocks: AtomicU64,
    dropped_frames: AtomicU64,
}

pub struct Offload {
    info: &'static PluginInfo,
    make: fn() -> Box<dyn Effect>,
    frame: usize,
    channels: usize,
    shared: Arc<Shared>,
    running: Option<Running>,
    latency: usize,
    dry: Vec<DelayLine>,
    /// Output frames the audio side owes the ring: played dry while the worker was late.
    owed: usize,
    worker_frame_seconds: f64,
}

impl Offload {
    /// `make` builds the effect (on the worker's side); `frame` is the size it processes in.
    pub fn new(info: &'static PluginInfo, make: fn() -> Box<dyn Effect>, frame: usize) -> Self {
        let shared = Arc::new(Shared { params: Params::new(info.params), reset: AtomicBool::new(false), offline: AtomicBool::new(false), last_ns: AtomicU64::new(0), late_blocks: AtomicU64::new(0), dropped_frames: AtomicU64::new(0) });
        Self { info, make, frame, channels: 1, shared, running: None, latency: 0, dry: Vec::new(), owed: 0, worker_frame_seconds: 0.01 }
    }

    /// Blocks the worker didn't deliver in time (they played dry).
    pub fn late_blocks(&self) -> u64 {
        self.shared.late_blocks.load(Ordering::Relaxed)
    }

    fn stop(&mut self) {
        if let Some(mut running) = self.running.take() {
            running.stop.store(true, Ordering::Relaxed);
            if let Some(thread) = running.thread.take() {
                thread.thread().unpark();
                let _ = thread.join();
            }
        }
    }
}

impl Drop for Offload {
    fn drop(&mut self) {
        self.stop();
    }
}

impl Plugin for Offload {
    fn info(&self) -> &'static PluginInfo {
        self.info
    }

    fn prepare(&mut self, sample_rate: f32, max_block: usize, channels: usize) {
        self.stop();
        let channels = channels.max(1);
        let frame = self.frame;
        // A host block the size of the frame needs one frame in hand; any other size, one more block.
        let handover = if max_block == frame { frame } else { frame + max_block };
        self.channels = channels;
        self.worker_frame_seconds = frame as f64 / sample_rate as f64;
        self.owed = 0;

        let capacity = (handover + 4 * frame + 2 * max_block) * channels;
        let (to_worker, mut worker_in) = rtrb::RingBuffer::new(capacity);
        let (mut worker_out, mut from_worker) = rtrb::RingBuffer::<f32>::new(capacity);
        // The hand-over: the first output is silence, then the worker's frames follow in step.
        if let Ok(chunk) = worker_out.write_chunk_uninit(handover * channels) {
            chunk.fill_from_iter(std::iter::repeat(0.0));
        }
        let _ = &mut from_worker;
        let stop = Arc::new(AtomicBool::new(false));
        let (shared, worker_stop, make) = (self.shared.clone(), stop.clone(), self.make);
        // The effect's own latency, from the worker once it has built the effect.
        let (latency_tx, latency_rx) = std::sync::mpsc::channel();
        let thread = std::thread::Builder::new()
            .name(format!("fx {}", self.info.id))
            .spawn(move || {
                // High, not critical: the worker has a frame of slack, the mix thread has none.
                let _scheduler = crate::realtime::ProAudio::join(false);
                crate::denormals::flush_to_zero();
                let mut effect = make();
                effect.prepare(sample_rate, frame, channels);
                let _ = latency_tx.send(effect.latency() as usize);
                let mut planar = vec![0.0f32; frame * channels];
                while !worker_stop.load(Ordering::Relaxed) {
                    if worker_in.slots() < frame * channels {
                        std::thread::park_timeout(Duration::from_millis(2));
                        continue;
                    }
                    if shared.reset.swap(false, Ordering::Relaxed) {
                        effect.reset();
                    }
                    effect.set_offline(shared.offline.load(Ordering::Relaxed));
                    if let Ok(chunk) = worker_in.read_chunk(frame * channels) {
                        let (a, b) = chunk.as_slices();
                        for (k, x) in a.iter().chain(b).enumerate() {
                            planar[(k % channels) * frame + k / channels] = *x;
                        }
                        chunk.commit_all();
                    }
                    let started = Instant::now();
                    effect.process(&mut AudioBlock::new(&mut planar, frame, frame, channels), &shared.params);
                    shared.last_ns.store(started.elapsed().as_nanos() as u64, Ordering::Relaxed);
                    match worker_out.write_chunk_uninit(frame * channels) {
                        Ok(chunk) => {
                            chunk.fill_from_iter((0..frame * channels).map(|k| planar[(k % channels) * frame + k / channels]));
                        }
                        Err(_) => {
                            shared.dropped_frames.fetch_add(1, Ordering::Relaxed);
                        }
                    }
                }
            })
            .expect("an effect worker thread");
        let own = latency_rx.recv_timeout(Duration::from_secs(30)).unwrap_or(0);
        self.latency = own + handover;
        self.dry = (0..channels).map(|_| DelayLine::new(self.latency + max_block + 1)).collect();
        self.running = Some(Running { to_worker, from_worker, thread: Some(thread), stop });
    }

    fn latency(&self) -> u32 {
        self.latency as u32
    }

    fn process(&mut self, audio: &mut AudioBlock, params: &Params) {
        let (frames, channels) = (audio.frames(), audio.channels().min(self.channels));
        // The controls go to the worker's copy; its meters come back.
        for (i, p) in self.info.params.iter().enumerate() {
            if p.meter {
                params.report(i, self.shared.params.get(i));
            } else {
                self.shared.params.set(i, params.get(i));
            }
        }
        // The dry path, delayed like the effect, for blocks the worker misses.
        for c in 0..channels {
            for x in audio.channel(c).iter() {
                self.dry[c].write(*x);
            }
        }
        let Some(running) = self.running.as_mut() else { return };
        let width = self.channels;
        if let Ok(chunk) = running.to_worker.write_chunk_uninit(frames * width) {
            let audio_ref = &*audio;
            chunk.fill_from_iter((0..frames * width).map(|k| audio_ref.channel((k % width).min(channels - 1))[k / width]));
        }
        if let Some(thread) = running.thread.as_ref() {
            thread.thread().unpark();
        }
        let blocking = BLOCKING.with(Cell::get);
        self.shared.offline.store(blocking, Ordering::Relaxed);
        if blocking {
            let started = Instant::now();
            while running.from_worker.slots() < (frames + self.owed) * width && started.elapsed() < Duration::from_secs(5) {
                if let Some(thread) = running.thread.as_ref() {
                    thread.thread().unpark();
                }
                std::thread::yield_now();
            }
        }
        // Frames played dry while late are skipped when they arrive.
        if self.owed > 0 {
            let skip = self.owed.min(running.from_worker.slots() / width);
            if let Ok(chunk) = running.from_worker.read_chunk(skip * width) {
                chunk.commit_all();
            }
            self.owed -= skip;
        }
        if running.from_worker.slots() >= frames * width {
            if let Ok(chunk) = running.from_worker.read_chunk(frames * width) {
                let (a, b) = chunk.as_slices();
                for (k, x) in a.iter().chain(b).enumerate() {
                    let c = k % width;
                    if c < channels {
                        audio.channel_mut(c)[k / width] = *x;
                    }
                }
                chunk.commit_all();
            }
        } else {
            self.owed += frames;
            self.shared.late_blocks.fetch_add(1, Ordering::Relaxed);
            for c in 0..channels {
                for (i, y) in audio.channel_mut(c).iter_mut().enumerate() {
                    *y = self.dry[c].read(self.latency + frames - i);
                }
            }
        }
    }

    fn own_time(&self) -> Option<Duration> {
        Some(Duration::from_nanos(self.shared.last_ns.load(Ordering::Relaxed)))
    }

    fn reset(&mut self) {
        self.shared.reset.store(true, Ordering::Relaxed);
        self.dry.iter_mut().for_each(DelayLine::clear);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make() -> Box<dyn Effect> {
        Box::new(crate::plugin::Lookahead::default())
    }

    #[test]
    fn offloaded_output_is_the_effect_delayed_by_a_fixed_amount() {
        let info = crate::plugin::create("lookahead-test").unwrap().info();
        for block in [480usize, 64] {
            let mut off = Offload::new(info, make, 480);
            let params = Params::new(info.params);
            Plugin::prepare(&mut off, 48_000.0, block, 1);
            let latency = Plugin::latency(&off) as usize;
            let mut out = Vec::new();
            let total = 48_000 / block;
            for b in 0..total {
                let mut data: Vec<f32> = (0..block).map(|i| if b * block + i == 1000 { 1.0 } else { 0.0 }).collect();
                Plugin::process(&mut off, &mut AudioBlock::new(&mut data, block, block, 1), &params);
                out.extend_from_slice(&data);
                // Give the worker its time, as a real block period would.
                std::thread::sleep(Duration::from_micros((block as u64 * 1_000_000 / 48_000) / 2));
            }
            let at = out.iter().position(|x| x.abs() > 0.5).expect("the impulse comes out");
            assert_eq!(at, 1000 + latency, "block {block}: late blocks {}", off.late_blocks());
        }
    }
}
