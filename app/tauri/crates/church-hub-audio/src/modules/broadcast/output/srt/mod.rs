//! The feed Church Hub's relay reads: an ffmpeg child that encodes the PCM it gets on stdin and serves it as SRT on
//! this computer. A thread of its own writes to its stdin from a one-second ring, so the output thread never waits on
//! ffmpeg: while no caller has joined, ffmpeg takes only a pipe's worth and the ring fills, and what doesn't fit is
//! dropped and counted. A child that exits (its caller left, an encoder error) starts again after 1, 2 or 5 s, then
//! every 10 s.

pub mod ffmpeg_args;

use super::feed_shared::{FeedShared, FeedState};
use crate::out::Out;
use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};
use std::time::Duration;

const RESTART_AFTER_S: [u64; 4] = [1, 2, 5, 10];
/// More than a pipe's worth taken in (one second of audio): a caller reads it.
const CONNECTED_SECONDS: u64 = 1;
/// The most audio a feed holds back for ffmpeg: more is dropped from the oldest end.
const MAX_BACKLOG_S: f32 = 0.2;

/// The running ffmpeg, to end it from another thread.
type Running = Arc<Mutex<Option<Child>>>;

/// The output thread's end: pushes 10 ms blocks without ever waiting.
pub struct SrtFeed {
    pub shared: Arc<FeedShared>,
    pub child: Running,
    ring: rtrb::Producer<f32>,
}

impl SrtFeed {
    pub fn push(&mut self, block: &[f32]) {
        match self.ring.write_chunk_uninit(block.len()) {
            Ok(chunk) => {
                chunk.fill_from_iter(block.iter().copied());
            }
            Err(_) => {
                self.shared.dropped_blocks.fetch_add(1, Ordering::Relaxed);
            }
        }
    }
}

impl Drop for SrtFeed {
    fn drop(&mut self) {
        self.shared.stop.store(true, Ordering::Relaxed);
        kill(&self.child);
    }
}

/// Ends ffmpeg now; the feed starts it again unless it stopped.
pub fn kill(child: &Running) {
    if let Some(child) = child.lock().expect("feed child").as_mut() {
        let _ = child.kill();
    }
}

pub fn spawn(
    port: u16,
    ffmpeg: PathBuf,
    args: Vec<String>,
    rate: u32,
    out: Out,
) -> Result<SrtFeed, String> {
    let (ring, reader) = rtrb::RingBuffer::new(rate as usize * 2);
    let shared = Arc::new(FeedShared::new(port, out));
    let child = Running::default();
    let (feed, running) = (shared.clone(), child.clone());
    std::thread::Builder::new()
        .name("broadcast feed".into())
        .spawn(move || supervise(&feed, &running, &ffmpeg, &args, reader, rate))
        .map_err(|e| e.to_string())?;
    Ok(SrtFeed {
        shared,
        child,
        ring,
    })
}

fn supervise(
    feed: &FeedShared,
    running: &Running,
    ffmpeg: &PathBuf,
    args: &[String],
    mut reader: rtrb::Consumer<f32>,
    rate: u32,
) {
    let mut attempt = 0usize;
    let last_line = Arc::new(Mutex::new(None::<String>));
    while !feed.stopped() {
        feed.set(FeedState::Starting, None);
        let connected = match run_child(feed, running, ffmpeg, args, &mut reader, rate, &last_line)
        {
            Ok(connected) => connected,
            Err(e) => {
                log::error!("broadcast feed: {e}");
                *last_line.lock().expect("last line") = Some(e);
                false
            }
        };
        if feed.stopped() {
            break;
        }
        let error = last_line.lock().expect("last line").take();
        feed.set(FeedState::Down, error);
        attempt = if connected { 0 } else { attempt + 1 };
        feed.restarts.fetch_add(1, Ordering::Relaxed);
        let wait = RESTART_AFTER_S[attempt.min(RESTART_AFTER_S.len() - 1)];
        for _ in 0..wait * 10 {
            if feed.stopped() {
                return;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        // What came in while it was down is old: the next child starts with the present.
        let stale = reader.slots();
        if let Ok(chunk) = reader.read_chunk(stale) {
            chunk.commit_all();
        }
    }
}

/// Runs one child until it exits or the feed stops; true when a caller had joined.
fn run_child(
    feed: &FeedShared,
    running: &Running,
    ffmpeg: &PathBuf,
    args: &[String],
    reader: &mut rtrb::Consumer<f32>,
    rate: u32,
    last_line: &Arc<Mutex<Option<String>>>,
) -> Result<bool, String> {
    let mut child = Command::new(ffmpeg)
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("{}: {e}", ffmpeg.display()))?;
    let mut stdin = child.stdin.take().expect("piped stdin");
    let stderr = child.stderr.take().expect("piped stderr");
    *running.lock().expect("feed child") = Some(child);
    let lines = last_line.clone();
    let _ = std::thread::Builder::new()
        .name("broadcast feed log".into())
        .spawn(move || {
            for line in BufReader::new(stderr).lines().map_while(Result::ok) {
                log::warn!("broadcast feed: {line}");
                *lines.lock().expect("last line") = Some(line);
            }
        });
    if feed.stopped() {
        kill(running);
    }
    feed.set(FeedState::Listening, None);
    let connected_bytes = rate as u64 * 2 * 4 * CONNECTED_SECONDS;
    let backlog = (rate as f32 * 2.0 * MAX_BACKLOG_S) as usize & !1;
    let (mut written, mut bytes) = (0u64, Vec::with_capacity(rate as usize * 8));
    while !feed.stopped() {
        let mut available = reader.slots();
        if available == 0 {
            std::thread::sleep(Duration::from_millis(5));
            continue;
        }
        // What piled up while ffmpeg waited for a caller is old: a caller gets the present, not a backlog.
        if available > backlog {
            let stale = (available - backlog) & !1;
            reader
                .read_chunk(stale)
                .expect("slots are there")
                .commit_all();
            feed.dropped_blocks
                .fetch_add((stale / 960) as u64, Ordering::Relaxed);
            available -= stale;
        }
        let chunk = reader.read_chunk(available).expect("slots are there");
        bytes.clear();
        let (a, b) = chunk.as_slices();
        bytes.extend(a.iter().chain(b).flat_map(|s| s.to_le_bytes()));
        chunk.commit_all();
        if stdin.write_all(&bytes).is_err() {
            break;
        }
        written += bytes.len() as u64;
        if written > connected_bytes && !feed.is_connected() {
            feed.set(FeedState::Connected, None);
        }
    }
    drop(stdin);
    let mut child = running
        .lock()
        .expect("feed child")
        .take()
        .expect("set above");
    let _ = child.kill();
    let status = child.wait().map_err(|e| e.to_string())?;
    log::info!("broadcast feed: ffmpeg exited ({status})");
    Ok(written > connected_bytes)
}
