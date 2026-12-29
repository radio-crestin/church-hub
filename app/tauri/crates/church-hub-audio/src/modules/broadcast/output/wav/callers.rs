//! Who reads the feed: a small HTTP server on 127.0.0.1 with one thing to serve, a thread per caller.

use super::line::{Line, Next, Start};
use super::{FEED_RATE, PATH};
use crate::modules::broadcast::output::feed_shared::{FeedShared, FeedState};
use std::io::{ErrorKind, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

/// A caller that asks nothing or takes nothing for this long is let go.
const PATIENCE: Duration = Duration::from_secs(3);
const WAIT: Duration = Duration::from_millis(200);
const MAX_REQUEST: usize = 8 * 1024;

pub fn accept(listener: TcpListener, feed: Arc<FeedShared>, line: Arc<Line>) {
    let joined = Arc::new(AtomicUsize::new(0));
    let mut last_ones = false;
    loop {
        let stream = match listener.accept() {
            Ok((stream, _)) => stream,
            Err(e) if last_ones && e.kind() == ErrorKind::WouldBlock => return,
            Err(e) => {
                log::warn!("broadcast feed: a caller could not join: {e}");
                if last_ones {
                    return;
                }
                std::thread::sleep(WAIT);
                continue;
            }
        };
        if feed.stopped() && !last_ones {
            // Those who called just before the mix stopped are still answered; then the port is free.
            last_ones = true;
            if let Err(e) = listener.set_nonblocking(true) {
                log::warn!("broadcast feed: its last callers are not answered: {e}");
                return;
            }
        }
        let (feed, line, joined) = (feed.clone(), line.clone(), joined.clone());
        let started = std::thread::Builder::new()
            .name("broadcast feed caller".into())
            .spawn(move || {
                if let Err(e) = serve(stream, &feed, &line, &joined) {
                    log::info!("broadcast feed: a caller left: {e}");
                }
            });
        if let Err(e) = started {
            log::error!("broadcast feed: no thread for a caller: {e}");
        }
    }
}

fn serve(
    mut stream: TcpStream,
    feed: &FeedShared,
    line: &Line,
    joined: &AtomicUsize,
) -> std::io::Result<()> {
    // On macOS and Windows it takes this over from the listener.
    stream.set_nonblocking(false)?;
    stream.set_nodelay(true)?;
    stream.set_read_timeout(Some(WAIT))?;
    stream.set_write_timeout(Some(PATIENCE))?;
    let Some(request) = request(&mut stream, feed)? else {
        return Ok(());
    };
    if !asks_for_the_feed(&request, feed.port) {
        return stream.write_all(
            b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
        );
    }
    let Some(start) = first_sound(feed, line) else {
        // The mix stopped, or its card gives no sound: OBS asks again in a second.
        return stream.write_all(
            b"HTTP/1.1 503 Service Unavailable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
        );
    };
    let drops = feed.drops.load(Ordering::Relaxed);
    joined.fetch_add(1, Ordering::Relaxed);
    feed.joined(start.at_ms);
    let sent = send(&mut stream, feed, line, start.frame, drops);
    let last = joined.fetch_sub(1, Ordering::Relaxed) == 1;
    if last && !feed.stopped() {
        feed.restarts.fetch_add(1, Ordering::Relaxed);
        feed.set(
            FeedState::Down,
            sent.as_ref().err().map(ToString::to_string),
        );
    }
    sent
}

fn send(
    stream: &mut TcpStream,
    feed: &FeedShared,
    line: &Line,
    mut next: u64,
    drops: u64,
) -> std::io::Result<()> {
    let mut bytes = Vec::with_capacity(16 * 1024);
    bytes.extend(b"HTTP/1.1 200 OK\r\nContent-Type: audio/wav\r\nCache-Control: no-store\r\nAccept-Ranges: none\r\nConnection: close\r\n\r\n");
    bytes.extend(wav_header());
    stream.write_all(&bytes)?;
    bytes.clear();
    while !feed.stopped() && feed.drops.load(Ordering::Relaxed) == drops {
        match line.read(next, WAIT, &mut bytes) {
            Next::Nothing => continue,
            Next::Read(to) => next = to,
            Next::Lost => {
                return Err(std::io::Error::other("it fell too far behind"));
            }
        }
        stream.write_all(&bytes)?;
        bytes.clear();
    }
    Ok(())
}

/// What the caller asks. None: it left, or the mix stopped before it began to ask. It is let go then: a connection
/// kept open for later (browsers and HTTP libraries do) would reach a mix that is over, not the one that started
/// again on this port.
fn request(stream: &mut TcpStream, feed: &FeedShared) -> std::io::Result<Option<String>> {
    let mut asked = Vec::new();
    let mut chunk = [0; 1024];
    let mut last = Instant::now();
    loop {
        match stream.read(&mut chunk) {
            Ok(0) if asked.is_empty() => return Ok(None),
            Ok(read) => {
                asked.extend(&chunk[..read]);
                last = Instant::now();
                let whole = asked.windows(4).any(|end| end == b"\r\n\r\n");
                if whole || read == 0 || asked.len() >= MAX_REQUEST {
                    return Ok(Some(String::from_utf8_lossy(&asked).into_owned()));
                }
            }
            // `WAIT` went by with nothing: Unix says WouldBlock, Windows TimedOut.
            Err(e)
                if matches!(
                    e.kind(),
                    ErrorKind::WouldBlock | ErrorKind::TimedOut | ErrorKind::Interrupted
                ) =>
            {
                if last.elapsed() >= PATIENCE {
                    return Err(e);
                }
            }
            Err(e) => return Err(e),
        }
        if feed.stopped() && asked.is_empty() {
            return Ok(None);
        }
    }
}

/// Only this computer's own address is answered, so no web page can reach the feed by a name of its own that points
/// here.
fn asks_for_the_feed(request: &str, port: u16) -> bool {
    let here = request
        .lines()
        .skip(1)
        .take_while(|line| !line.is_empty())
        .filter_map(|line| line.split_once(':'))
        .any(|(name, value)| {
            name.eq_ignore_ascii_case("host") && value.trim() == format!("127.0.0.1:{port}")
        });
    here && request.starts_with(&format!("GET {PATH} "))
}

/// Where the caller starts; one that asks before the card's first sound waits for it.
fn first_sound(feed: &FeedShared, line: &Line) -> Option<Start> {
    let asked = Instant::now();
    while !feed.stopped() {
        let start = line.start();
        if start.is_some() || asked.elapsed() >= PATIENCE {
            return start;
        }
        std::thread::sleep(Duration::from_millis(10));
    }
    None
}

/// 32-bit float stereo with no length: a reader takes the largest one as "until it ends".
fn wav_header() -> Vec<u8> {
    let (rate, frame) = (FEED_RATE as u32, 8u16);
    let mut header = Vec::with_capacity(44);
    header.extend(b"RIFF\xff\xff\xff\xffWAVEfmt ");
    header.extend(16u32.to_le_bytes());
    header.extend(3u16.to_le_bytes());
    header.extend(2u16.to_le_bytes());
    header.extend(rate.to_le_bytes());
    header.extend((rate * u32::from(frame)).to_le_bytes());
    header.extend(frame.to_le_bytes());
    header.extend(32u16.to_le_bytes());
    header.extend(b"data\xff\xff\xff\xff");
    header
}
