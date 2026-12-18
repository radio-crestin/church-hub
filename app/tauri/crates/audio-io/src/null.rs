//! The null device: no sound card, a clock thread that runs the callback every period with silent input and
//! discards the output. For machines without an interface and tests; the practice card (practice.rs) is the same
//! clock with a band on its inputs.

use crate::driver::Driver;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

pub const NULL_DEVICE_ID: &str = "null";
pub const NULL_CHANNELS: u16 = 32;
pub const NULL_SAMPLE_RATE: u32 = 48_000;

/// The clock thread; stopped and joined when dropped.
pub(crate) struct NullRunner {
    stop: Arc<AtomicBool>,
    thread: Option<JoinHandle<()>>,
}

impl NullRunner {
    /// `band`: the practice card's inputs instead of silence.
    pub fn start(
        mut driver: Driver,
        frames: usize,
        sample_rate: u32,
        band: bool,
    ) -> Result<Self, String> {
        let stop = Arc::new(AtomicBool::new(false));
        let stopping = stop.clone();
        let period = Duration::from_secs_f64(frames as f64 / sample_rate as f64);
        let thread = std::thread::Builder::new()
            .name("audio-null".into())
            .spawn(move || {
                crate::realtime::promote_current_thread(frames as u32, sample_rate);
                crate::denormals::flush_to_zero();
                let mut next = Instant::now() + period;
                let mut position = 0u64;
                while !stopping.load(Ordering::Relaxed) {
                    let started = Instant::now();
                    if band {
                        for c in 0..driver.input.channels {
                            for (f, s) in driver.input.channel_mut(c, frames).iter_mut().enumerate()
                            {
                                *s = crate::practice::sample(c, position + f as u64, sample_rate);
                            }
                        }
                    } else {
                        driver.input.clear(frames);
                    }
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
