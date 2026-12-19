//! One feed: an ffmpeg child that encodes the PCM it gets on stdin and serves it as SRT on this computer. A thread
//! of its own writes to its stdin from a one-second ring, so the output thread never waits on ffmpeg: while no
//! caller has joined, ffmpeg takes only a pipe's worth and the ring fills, and what doesn't fit is dropped and
//! counted. A child that exits (its caller left, an encoder error) starts again after 1, 2 or 5 s, then every 10 s.

use super::super::model::now_ms;
use crate::out::Out;
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

const RESTART_AFTER_S: [u64; 4] = [1, 2, 5, 10];
/// More than a pipe's worth taken in (one second of audio): a caller reads it.
const CONNECTED_SECONDS: u64 = 1;
/// The most audio a feed holds back for ffmpeg: more is dropped from the oldest end.
const MAX_BACKLOG_S: f32 = 0.2;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FeedState {
    Starting,
    Listening,
    Connected,
    Down,
}

impl FeedState {
    fn word(self) -> &'static str {
        match self {
            FeedState::Starting => "starting",
            FeedState::Listening => "listening",
            FeedState::Connected => "connected",
            FeedState::Down => "down",
        }
    }
}

pub struct FeedShared {
    pub id: &'static str,
    pub port: u16,
    state: Mutex<(FeedState, Option<String>)>,
    restarts: AtomicU64,
    dropped_blocks: AtomicU64,
    stop: AtomicBool,
    child: Mutex<Option<Child>>,
    out: Out,
}

impl FeedShared {
    pub fn status(&self) -> Value {
        let (state, error) = self.state.lock().expect("feed state").clone();
        json!({
            "id": self.id,
            "port": self.port,
            "state": state.word(),
            "restarts": self.restarts.load(Ordering::Relaxed),
            "droppedMs": self.dropped_blocks.load(Ordering::Relaxed) * 10,
            "error": error,
        })
    }

    pub fn is_connected(&self) -> bool {
        self.state.lock().expect("feed state").0 == FeedState::Connected
    }

    fn set(&self, state: FeedState, error: Option<String>) {
        let mut now = self.state.lock().expect("feed state");
        if now.0 == state {
            return;
        }
        *now = (state, error);
        drop(now);
        self.out
            .event("broadcast.state", json!({ "feeds": [self.status()] }));
        self.out.event(
            "broadcast.event",
            json!({ "at": now_ms(), "kind": "output", "message": format!("Feed {}: {}", self.id, state.word()) }),
        );
    }

    /// Ends the child now (the test hook's dropped feed); the feed starts it again as after any exit.
    pub fn kill(&self) {
        if let Some(child) = self.child.lock().expect("feed child").as_mut() {
            let _ = child.kill();
        }
    }

    pub fn stop(&self) {
        self.stop.store(true, Ordering::Relaxed);
        self.kill();
    }
}

/// The output thread's end: pushes 10 ms blocks without ever waiting.
pub struct Feed {
    pub shared: Arc<FeedShared>,
    ring: rtrb::Producer<f32>,
}

impl Feed {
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

impl Drop for Feed {
    fn drop(&mut self) {
        self.shared.stop();
    }
}

pub fn spawn(
    id: &'static str,
    port: u16,
    ffmpeg: PathBuf,
    args: Vec<String>,
    rate: u32,
    out: Out,
) -> Result<Feed, String> {
    let (ring, reader) = rtrb::RingBuffer::new(rate as usize * 2);
    let shared = Arc::new(FeedShared {
        id,
        port,
        state: Mutex::new((FeedState::Starting, None)),
        restarts: AtomicU64::new(0),
        dropped_blocks: AtomicU64::new(0),
        stop: AtomicBool::new(false),
        child: Mutex::new(None),
        out,
    });
    let feed = shared.clone();
    std::thread::Builder::new()
        .name(format!("broadcast feed {id}"))
        .spawn(move || supervise(&feed, &ffmpeg, &args, reader, rate))
        .map_err(|e| e.to_string())?;
    Ok(Feed { shared, ring })
}

fn supervise(
    feed: &FeedShared,
    ffmpeg: &PathBuf,
    args: &[String],
    mut reader: rtrb::Consumer<f32>,
    rate: u32,
) {
    let mut attempt = 0usize;
    let last_line = Arc::new(Mutex::new(None::<String>));
    while !feed.stop.load(Ordering::Relaxed) {
        feed.set(FeedState::Starting, None);
        let connected = match run_child(feed, ffmpeg, args, &mut reader, rate, &last_line) {
            Ok(connected) => connected,
            Err(e) => {
                log::error!("broadcast feed {}: {e}", feed.id);
                *last_line.lock().expect("last line") = Some(e);
                false
            }
        };
        if feed.stop.load(Ordering::Relaxed) {
            break;
        }
        let error = last_line.lock().expect("last line").take();
        feed.set(FeedState::Down, error);
        attempt = if connected { 0 } else { attempt + 1 };
        feed.restarts.fetch_add(1, Ordering::Relaxed);
        let wait = RESTART_AFTER_S[attempt.min(RESTART_AFTER_S.len() - 1)];
        for _ in 0..wait * 10 {
            if feed.stop.load(Ordering::Relaxed) {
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
    *feed.child.lock().expect("feed child") = Some(child);
    let (id, lines) = (feed.id, last_line.clone());
    let _ = std::thread::Builder::new()
        .name(format!("broadcast feed {id} log"))
        .spawn(move || {
            for line in BufReader::new(stderr).lines().map_while(Result::ok) {
                log::warn!("broadcast feed {id}: {line}");
                *lines.lock().expect("last line") = Some(line);
            }
        });
    if feed.stop.load(Ordering::Relaxed) {
        feed.kill();
    }
    feed.set(FeedState::Listening, None);
    let connected_bytes = rate as u64 * 2 * 4 * CONNECTED_SECONDS;
    let backlog = (rate as f32 * 2.0 * MAX_BACKLOG_S) as usize & !1;
    let (mut written, mut bytes) = (0u64, Vec::with_capacity(rate as usize * 8));
    while !feed.stop.load(Ordering::Relaxed) {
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
    let mut child = feed
        .child
        .lock()
        .expect("feed child")
        .take()
        .expect("set above");
    let _ = child.kill();
    let status = child.wait().map_err(|e| e.to_string())?;
    log::info!("broadcast feed {}: ffmpeg exited ({status})", feed.id);
    Ok(written > connected_bytes)
}
