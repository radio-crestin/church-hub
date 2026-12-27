//! The null device: no sound card, a clock thread that runs the callback every period with silent input and
//! discards the output. For machines without an interface and tests; the practice card (practice.rs) is the same
//! clock with a band on its inputs, and so are the test cards (test_cards.rs), each with a clock of its own.

use crate::driver::Driver;
use crate::planar::Planar;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

pub const NULL_DEVICE_ID: &str = "null";
pub const NULL_CHANNELS: u16 = 32;
pub const NULL_SAMPLE_RATE: u32 = 48_000;

/// What the inputs hear: fills this many frames of them from this stream position on, on the clock thread.
pub(crate) type Sound = Box<dyn FnMut(&mut Planar, u64, usize) + Send>;

/// The clock thread; stopped and joined when dropped.
pub(crate) struct NullRunner {
    /// Ends the clock when set, as a device that goes away.
    pub stop: Arc<AtomicBool>,
    thread: Option<JoinHandle<()>>,
}

impl NullRunner {
    /// `speed`: how fast it runs against this computer's clock (1: on it).
    pub fn start(
        mut driver: Driver,
        frames: usize,
        sample_rate: u32,
        speed: f64,
        mut sound: Sound,
    ) -> Result<Self, String> {
        let stop = Arc::new(AtomicBool::new(false));
        let stopping = stop.clone();
        let period = Duration::from_secs_f64(frames as f64 / (sample_rate as f64 * speed));
        let thread = std::thread::Builder::new()
            .name("audio-null".into())
            .spawn(move || {
                crate::realtime::promote_current_thread(frames as u32, sample_rate);
                crate::denormals::flush_to_zero();
                let mut next = Instant::now() + period;
                let mut position = 0u64;
                while !stopping.load(Ordering::Relaxed) {
                    let started = Instant::now();
                    sound(&mut driver.input, position, frames);
                    driver.process(frames);
                    position += frames as u64;
                    driver.finish(frames, started);
                    let now = Instant::now();
                    if next > now {
                        std::thread::sleep(next - now);
                    } else if now - next > period * 4 {
                        // Far behind (the machine slept): start the clock again rather than catch up in a burst.
                        next = now;
                    }
                    next += period;
                }
            })
            .map_err(|e| e.to_string())?;
        Ok(Self {
            stop,
            thread: Some(thread),
        })
    }
}

impl Drop for NullRunner {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
        if let Some(thread) = self.thread.take() {
            if thread.join().is_err() {
                log::error!("the null device's clock thread panicked");
            }
        }
    }
}
