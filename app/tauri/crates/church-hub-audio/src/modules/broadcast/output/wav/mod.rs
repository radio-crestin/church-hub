//! The feed OBS reads: the mix as endless WAV over HTTP on this computer. A caller first gets the last `HOLD` of it
//! at once, so whenever OBS joins it plays the same time behind, with that much in hand against a stall; and the
//! sound is on the computer's clock (`clock_lock`), so it stays there for hours.

mod callers;
mod clock_lock;
pub mod line;
mod sinc_resampler;

use super::feed_shared::{FeedShared, FeedState};
use crate::out::Out;
use line::Line;
use sinc_resampler::SincResampler;
use std::net::{Ipv4Addr, TcpListener, TcpStream};
use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::Duration;

/// The rate OBS mixes at.
pub const FEED_RATE: f64 = 48_000.0;
/// How far behind a caller starts.
pub const HOLD: Duration = Duration::from_millis(200);
pub const PATH: &str = "/mix.wav";

pub struct WavFeed {
    pub shared: Arc<FeedShared>,
    pub line: Arc<Line>,
    rate: f64,
    resampler: SincResampler,
    made: Vec<f32>,
}

impl WavFeed {
    pub fn push(&mut self, block: &[f32]) {
        self.made.clear();
        self.resampler
            .push(block, self.line.stretch(), &mut self.made);
        let card_s = block.len() as f64 / 2.0 / self.rate;
        self.line.append(&self.made, card_s);
    }
}

impl Drop for WavFeed {
    fn drop(&mut self) {
        stop(&self.shared);
    }
}

pub fn spawn(port: u16, rate: u32, out: Out) -> Result<WavFeed, String> {
    let listener = bind(port)?;
    let shared = Arc::new(FeedShared::new(port, out));
    let line = Arc::new(Line::new());
    let (feed, sound) = (shared.clone(), line.clone());
    std::thread::Builder::new()
        .name("broadcast feed".into())
        .spawn(move || callers::accept(listener, feed, sound))
        .map_err(|e| e.to_string())?;
    shared.set(FeedState::Listening, None);
    Ok(WavFeed {
        shared,
        line,
        rate: f64::from(rate),
        resampler: SincResampler::new(f64::from(rate), FEED_RATE),
        made: Vec::with_capacity(4_096),
    })
}

/// Lets the callers go and frees the port: a call to itself wakes the listener.
pub fn stop(shared: &FeedShared) {
    if !shared.stop.swap(true, Ordering::Relaxed) {
        let _ = TcpStream::connect((Ipv4Addr::LOCALHOST, shared.port));
    }
}

/// An output that starts again takes its port back as soon as the one before it let go.
fn bind(port: u16) -> Result<TcpListener, String> {
    let mut last = String::new();
    for _ in 0..20 {
        match TcpListener::bind((Ipv4Addr::LOCALHOST, port)) {
            Ok(listener) => return Ok(listener),
            Err(e) => last = e.to_string(),
        }
        std::thread::sleep(Duration::from_millis(50));
    }
    Err(format!("port {port}: {last}"))
}

#[cfg(test)]
mod tests;
