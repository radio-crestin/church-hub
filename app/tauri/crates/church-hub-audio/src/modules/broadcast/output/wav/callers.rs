//! Who reads the feed: a small HTTP server on 127.0.0.1 with one thing to serve, a thread per caller.

use super::line::{Line, Next};
use super::{FEED_RATE, PATH};
use crate::modules::broadcast::output::feed_shared::{FeedShared, FeedState};
use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Duration;

/// A caller that asks nothing or takes nothing for this long is let go.
const PATIENCE: Duration = Duration::from_secs(3);
const WAIT: Duration = Duration::from_millis(200);
const MAX_REQUEST: u64 = 8 * 1024;

pub fn accept(listener: TcpListener, feed: Arc<FeedShared>, line: Arc<Line>) {
    let joined = Arc::new(AtomicUsize::new(0));
    for stream in listener.incoming() {
        if feed.stopped() {
            return;
        }
        let stream = match stream {
            Ok(stream) => stream,
            Err(e) => {
                log::warn!("broadcast feed: a caller could not join: {e}");
                std::thread::sleep(WAIT);
                continue;
            }
        };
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
    stream.set_nodelay(true)?;
    stream.set_read_timeout(Some(PATIENCE))?;
    stream.set_write_timeout(Some(PATIENCE))?;
    if !asks_for_the_feed(&stream, feed.port)? {
        return stream.write_all(
            b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
        );
    }
    let Some(start) = line.start() else {
        // No sound from the card yet: OBS asks again in a second.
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

/// Reads the request; only this computer's own address is answered, so no web page can reach the feed by a name of
/// its own that points here.
fn asks_for_the_feed(stream: &TcpStream, port: u16) -> std::io::Result<bool> {
    let mut lines = BufReader::new(std::io::Read::take(stream, MAX_REQUEST)).lines();
    let request = lines.next().transpose()?.unwrap_or_default();
    let mut here = false;
    for line in lines {
        let line = line?;
        if line.is_empty() {
            break;
        }
        let (name, value) = line.split_once(':').unwrap_or_default();
        here |= name.eq_ignore_ascii_case("host") && value.trim() == format!("127.0.0.1:{port}");
    }
    Ok(here && request.starts_with(&format!("GET {PATH} ")))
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
