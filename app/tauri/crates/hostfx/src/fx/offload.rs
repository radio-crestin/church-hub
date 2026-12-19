//! Runs an effect on a worker thread of its own, for effects that allocate or whose CPU comes in
//! bursts (WebRTC's AGC2, DeepFilterNet's model): the audio side only copies blocks into a
//! lock-free ring and takes processed ones out, so nothing the effect does can stall it.
//!
//! The effect is built on the worker thread and never leaves it, so it needn't be `Send` (DeepFilterNet's
//! model isn't): an offloaded effect implements `Effect`, which every `Plugin` does too.
//!
//! The worker processes fixed frames (`frame` samples); the output is delayed by a fixed amount
//! (the effect's own latency, the hand-over and a short crossfade margin: `latency`), so the mix can
//! line it up. The hand-over is sized from the effect's declared `budget` (the most a frame may take
//! on the worker) and the host's block: the frame to collect, the budget, and the blocks' misalignment
//! with frames. If the worker is ever late anyway, that block plays the dry signal delayed by the same
//! amount (counted in `late_blocks`), crossfaded in and out over `CROSSFADE` (the output runs that far
//! behind the ring, so the fade towards dry starts before the gap), and the worker's late output is
//! dropped when it arrives, so timing never drifts.
//!
//! The worker sleeps while it has no frame (no wake-ups while idle); the audio side wakes it only when a
//! whole frame is waiting and it is asleep.

use crate::dsp::DelayLine;
use crate::plugin::{AudioBlock, Params, Plugin, PluginInfo};
use std::sync::atomic::{fence, AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::cell::Cell;
use std::time::{Duration, Instant};

/// The crossfade between the worker's output and the delayed dry signal when the worker is late, and back.
const CROSSFADE_SECONDS: f64 = 0.002;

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
    /// The worker sleeps (or is about to): the audio side wakes it when a frame is waiting.
    parked: AtomicBool,
}

pub struct Offload {
    info: &'static PluginInfo,
    make: fn() -> Box<dyn Effect>,
    frame: usize,
    /// The most the effect may take for a frame on its worker.
    budget: Duration,
    channels: usize,
    shared: Arc<Shared>,
    running: Option<Running>,
    latency: usize,
    /// The ring's samples per channel, to tell how much input waits for the worker.
    capacity: usize,
    dry: Vec<DelayLine>,
    /// Output frames the audio side owes the ring: played dry while the worker was late.
    owed: usize,
    /// The worker's output, `crossfade` samples ahead of what plays: a ring per channel and whether each sample
    /// came from the worker in time (false: the worker was late there, dry plays).
    ahead: Vec<Vec<f32>>,
    in_time: Vec<bool>,
    head: usize,
    crossfade: usize,
    /// Samples played since the last late one (up to `crossfade`): the fade back to the worker's output.
    since_late: usize,
    /// Each sample's distance to the next late one (up to `crossfade`), for one block.
    to_late: Vec<usize>,
}

impl Offload {
    /// `make` builds the effect (on the worker's side); `frame` is the size it processes in, `budget` the most a
    /// frame may take there (live, a slower effect plays late blocks dry).
    pub fn new(info: &'static PluginInfo, make: fn() -> Box<dyn Effect>, frame: usize, budget: Duration) -> Self {
        let shared = Arc::new(Shared {
            params: Params::new(info.params),
            reset: AtomicBool::new(false),
            offline: AtomicBool::new(false),
            last_ns: AtomicU64::new(0),
            late_blocks: AtomicU64::new(0),
            dropped_frames: AtomicU64::new(0),
            parked: AtomicBool::new(false),
        });
        Self {
            info,
            make,
            frame,
            budget,
            channels: 1,
            shared,
            running: None,
            latency: 0,
            capacity: 0,
            dry: Vec::new(),
            owed: 0,
            ahead: Vec::new(),
            in_time: Vec::new(),
            head: 0,
            crossfade: 1,
            since_late: 0,
            to_late: Vec::new(),
        }
    }

    /// Output samples the worker has to be ahead by so that every frame is back in time, given that it may take
    /// `budget` samples: the frame being collected, the budget for each frame one block can complete, and how far
    /// block ends fall from frame ends (none when blocks divide frames).
    pub fn handover(frame: usize, max_block: usize, budget: usize) -> usize {
        let aligned = gcd(frame, max_block);
        let burst = max_block.div_ceil(frame);
        (frame + max_block - 2 * aligned + burst * budget).div_ceil(aligned) * aligned
    }

    /// Blocks the worker didn't deliver in time (they played dry).
    pub fn late_blocks(&self) -> u64 {
        self.shared.late_blocks.load(Ordering::Relaxed)
    }

    /// Wakes the worker if it sleeps and a whole frame waits for it. Audio thread: a system call only then.
    fn wake(&self, running: &Running) {
        let waiting = self.capacity - running.to_worker.slots();
        if waiting < self.frame * self.channels {
            return;
        }
        // Pairs with the worker's fence: either it sees the frame, or this sees it parked.
        fence(Ordering::SeqCst);
        if self.shared.parked.swap(false, Ordering::Relaxed) {
            if let Some(thread) = running.thread.as_ref() {
                thread.thread().unpark();
            }
        }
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

fn gcd(a: usize, b: usize) -> usize {
    if b == 0 {
        a.max(1)
    } else {
        gcd(b, a % b)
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
        let handover = Self::handover(frame, max_block, (self.budget.as_secs_f64() * sample_rate as f64).ceil() as usize);
        self.channels = channels;
        self.owed = 0;
        self.crossfade = ((CROSSFADE_SECONDS * sample_rate as f64).round() as usize).max(1);
        self.ahead = vec![vec![0.0; self.crossfade + max_block]; channels];
        self.in_time = vec![true; self.crossfade + max_block];
        self.to_late = vec![0; max_block];
        self.head = 0;
        self.since_late = self.crossfade;
        self.shared.parked.store(false, Ordering::Relaxed);

        let capacity = (handover + 4 * frame + 2 * max_block) * channels;
        self.capacity = capacity;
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
                // High, not critical: the worker has its budget of slack, the mix thread has none.
                let _scheduler = crate::realtime::ProAudio::join(false);
                crate::denormals::flush_to_zero();
                let mut effect = make();
                effect.prepare(sample_rate, frame, channels);
                let _ = latency_tx.send(effect.latency() as usize);
                let mut planar = vec![0.0f32; frame * channels];
                while !worker_stop.load(Ordering::Relaxed) {
                    if worker_in.slots() < frame * channels {
                        // Asleep until the audio side has a frame (or the effect stops): no wake-ups while idle.
                        shared.parked.store(true, Ordering::Relaxed);
                        fence(Ordering::SeqCst);
                        if worker_in.slots() < frame * channels && !worker_stop.load(Ordering::Relaxed) {
                            std::thread::park();
                        }
                        shared.parked.store(false, Ordering::Relaxed);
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
        self.latency = own + handover + self.crossfade;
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
        let blocking = BLOCKING.with(Cell::get);
        self.shared.offline.store(blocking, Ordering::Relaxed);
        let running = self.running.as_ref().expect("running");
        self.wake(running);
        if blocking {
            let started = Instant::now();
            while running.from_worker.slots() < (frames + self.owed) * width && started.elapsed() < Duration::from_secs(5) {
                self.wake(running);
                std::thread::yield_now();
            }
        }
        let running = self.running.as_mut().expect("running");
        // Frames played dry while late are skipped when they arrive.
        if self.owed > 0 {
            let skip = self.owed.min(running.from_worker.slots() / width);
            if let Ok(chunk) = running.from_worker.read_chunk(skip * width) {
                chunk.commit_all();
            }
            self.owed -= skip;
        }
        // The worker's output (or the gap where it was late) joins the end of `ahead`.
        let size = self.in_time.len();
        let tail = self.head + self.crossfade;
        let in_time = running.from_worker.slots() >= frames * width;
        if in_time {
            if let Ok(chunk) = running.from_worker.read_chunk(frames * width) {
                let (a, b) = chunk.as_slices();
                for (k, x) in a.iter().chain(b).enumerate() {
                    self.ahead[k % width][(tail + k / width) % size] = *x;
                }
                chunk.commit_all();
            }
        } else {
            self.owed += frames;
            self.shared.late_blocks.fetch_add(1, Ordering::Relaxed);
        }
        for i in 0..frames {
            self.in_time[(tail + i) % size] = in_time;
        }
        // Each sample's distance to the next late one, looking `crossfade` past the block.
        let mut next = usize::MAX;
        for j in (0..frames + self.crossfade).rev() {
            if !self.in_time[(self.head + j) % size] {
                next = j;
            }
            if j < frames {
                self.to_late[j] = next.saturating_sub(j).min(self.crossfade);
            }
        }
        // The oldest block of `ahead` plays, faded towards the delayed dry signal around late samples.
        let fade = 1.0 / self.crossfade as f32;
        for i in 0..frames {
            let at = (self.head + i) % size;
            self.since_late = if self.in_time[at] { (self.since_late + 1).min(self.crossfade) } else { 0 };
            let wet = self.since_late.min(self.to_late[i]) as f32 * fade;
            for c in 0..channels {
                let y = &mut audio.channel_mut(c)[i];
                *y = if wet >= 1.0 { self.ahead[c][at] } else { wet * self.ahead[c][at] + (1.0 - wet) * self.dry[c].read(self.latency + frames - i) };
            }
        }
        self.head = (self.head + frames) % size;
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

    const BUDGET: Duration = Duration::from_millis(10);

    #[test]
    fn the_handover_covers_the_frame_the_budget_and_the_blocks() {
        // Blocks the size of the frame: the budget alone (the frame comes whole).
        assert_eq!(Offload::handover(480, 480, 480), 480);
        // 64-sample blocks (1.3 ms): the frame being collected and the whole budget, not one block of slack.
        assert_eq!(Offload::handover(480, 64, 480), 960);
        assert_eq!(Offload::handover(480, 160, 240), 640, "rounded to whole blocks");
        // A block of several frames: each frame it completes may take the budget.
        assert_eq!(Offload::handover(480, 1024, 480), 480 + 1024 - 64 + 3 * 480);
    }

    #[test]
    fn offloaded_output_is_the_effect_delayed_by_the_latency_it_reports() {
        let info = crate::plugin::create("lookahead-test").unwrap().info();
        for block in [480usize, 64, 128, 160, 1024] {
            let mut off = Offload::new(info, make, 480, BUDGET);
            let params = Params::new(info.params);
            Plugin::prepare(&mut off, 48_000.0, block, 1);
            let latency = Plugin::latency(&off) as usize;
            assert_eq!(latency, 96 + Offload::handover(480, block, 480) + off.crossfade, "the lookahead's own, the hand-over and the crossfade");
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

    static STALL_FRAMES: AtomicU64 = AtomicU64::new(0);

    /// Halves the signal, and stalls for 40 ms on its 30th frame.
    struct Stall;

    impl Effect for Stall {
        fn prepare(&mut self, _: f32, _: usize, _: usize) {}
        fn latency(&self) -> u32 {
            0
        }
        fn process(&mut self, audio: &mut AudioBlock, _: &Params) {
            if STALL_FRAMES.fetch_add(1, Ordering::Relaxed) == 30 {
                std::thread::sleep(Duration::from_millis(40));
            }
            audio.channels_mut().for_each(|c| c.iter_mut().for_each(|x| *x *= 0.5));
        }
        fn reset(&mut self) {}
    }

    #[test]
    fn a_late_worker_crossfades_to_dry_and_back_without_a_click() {
        let info = crate::plugin::create("passthrough").unwrap().info();
        let block = 64;
        let mut off = Offload::new(info, || Box::new(Stall), 480, BUDGET);
        let params = Params::new(info.params);
        Plugin::prepare(&mut off, 48_000.0, block, 1);
        // A level that rises slowly to 0.5: the worker's output is half of it, the dry path all of it.
        let level = |n: usize| 0.5 * (n as f32 / 4800.0).min(1.0);
        let (period, started) = (Duration::from_secs_f64(block as f64 / 48_000.0), Instant::now());
        let mut out = Vec::new();
        for b in 0..48_000 / block {
            let mut data: Vec<f32> = (0..block).map(|i| level(b * block + i)).collect();
            Plugin::process(&mut off, &mut AudioBlock::new(&mut data, block, block, 1), &params);
            out.extend_from_slice(&data);
            // In real time, as a device would call it.
            if let Some(wait) = (period * (b as u32 + 1)).checked_sub(started.elapsed()) {
                std::thread::sleep(wait);
            }
        }
        assert!(off.late_blocks() > 0, "the stall made the worker late");
        let jump = out.windows(2).map(|w| (w[1] - w[0]).abs()).fold(0.0f32, f32::max);
        // A hard switch would jump by 0.25 (from half the level to all of it).
        assert!(jump < 0.01, "a {jump} jump");
        assert!(out.iter().any(|&y| y > 0.4), "the late blocks played dry");
        assert!((out[out.len() - 1] - 0.25).abs() < 1e-4, "back on the worker's output: {}", out[out.len() - 1]);
    }

    #[test]
    fn an_idle_worker_sleeps_until_a_whole_frame_waits() {
        let info = crate::plugin::create("lookahead-test").unwrap().info();
        let mut off = Offload::new(info, make, 480, BUDGET);
        let params = Params::new(info.params);
        Plugin::prepare(&mut off, 48_000.0, 64, 1);
        std::thread::sleep(Duration::from_millis(50));
        assert!(off.shared.parked.load(Ordering::Relaxed), "asleep with nothing to do");
        let mut data = vec![0.1f32; 64];
        for _ in 0..7 {
            Plugin::process(&mut off, &mut AudioBlock::new(&mut data, 64, 64, 1), &params);
        }
        assert!(off.shared.parked.load(Ordering::Relaxed), "448 samples: not a frame yet, so not woken");
        Plugin::process(&mut off, &mut AudioBlock::new(&mut data, 64, 64, 1), &params);
        let until = Instant::now() + Duration::from_secs(2);
        while off.running.as_ref().unwrap().from_worker.slots() <= Offload::handover(480, 64, 480) - 8 * 64 && Instant::now() < until {
            std::thread::yield_now();
        }
        assert!(off.running.as_ref().unwrap().from_worker.slots() > Offload::handover(480, 64, 480) - 8 * 64, "woken for the frame, it processed it");
    }
}
