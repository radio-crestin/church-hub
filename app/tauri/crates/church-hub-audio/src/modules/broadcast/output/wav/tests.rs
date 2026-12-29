use super::*;
use crate::out::Out;
use std::io::{Read, Write};
use std::time::Instant;

fn free_port() -> u16 {
    let probe = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
    probe.local_addr().unwrap().port()
}

fn call(port: u16, request: &str) -> TcpStream {
    let mut stream = TcpStream::connect((Ipv4Addr::LOCALHOST, port)).unwrap();
    stream
        .set_read_timeout(Some(Duration::from_secs(2)))
        .unwrap();
    stream.write_all(request.as_bytes()).unwrap();
    stream
}

fn read(stream: &mut TcpStream, bytes: usize) -> Vec<u8> {
    let mut got = vec![0; bytes];
    stream.read_exact(&mut got).unwrap();
    got
}

/// Pushes a card's worth of blocks in real time from another thread, each sample the seconds it was made after `start`.
fn card(mut feed: WavFeed, start: Instant) -> std::sync::mpsc::Sender<()> {
    let (stop, stopped) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        for block in 1.. {
            let due = start + Duration::from_millis(10 * block);
            if stopped.recv_timeout(due.saturating_duration_since(Instant::now()))
                == Err(std::sync::mpsc::RecvTimeoutError::Disconnected)
            {
                return;
            }
            let from = (block - 1) as f32 * 0.01;
            let sound: Vec<f32> = (0..480)
                .flat_map(|i| [from + i as f32 / 48_000.0; 2])
                .collect();
            feed.push(&sound);
        }
    });
    stop
}

#[test]
fn whenever_it_is_called_a_caller_starts_the_same_time_behind_and_only_here() {
    let port = free_port();
    let feed = spawn(port, 48_000, Out::to(Box::new(std::io::sink()))).unwrap();
    let shared = feed.shared.clone();
    let ours = format!("GET /mix.wav HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n\r\n");
    // One that asks before the card's first sound waits for it.
    let mut early = call(port, &ours);
    std::thread::sleep(Duration::from_millis(300));
    let start = Instant::now();
    let stop_card = card(feed, start);
    assert_eq!(read(&mut early, 12), b"HTTP/1.1 200");
    let header = b"HTTP/1.1 200 OK\r\nContent-Type: audio/wav\r\nCache-Control: no-store\r\nAccept-Ranges: none\r\nConnection: close\r\n\r\n".len() + 44;
    let mut behind = Vec::new();
    for wait in [700, 333, 128] {
        std::thread::sleep(Duration::from_millis(wait));
        let mut stream = call(port, &ours);
        let head = read(&mut stream, header + 8 * 480);
        let at = start.elapsed().as_secs_f32();
        let first = f32::from_le_bytes(head[header..header + 4].try_into().unwrap());
        behind.push((at - first) * 1_000.0);
    }
    for ms in &behind {
        // The hold, the blocks' 10 ms and what a busy machine adds.
        assert!((200.0..240.0).contains(ms), "{behind:?}");
    }

    for request in [
        "GET / HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n".to_string(),
        format!("GET /mix.wav HTTP/1.1\r\nHost: evil.example:{port}\r\n\r\n"),
    ] {
        let answer = read(&mut call(port, &request), 12);
        assert_eq!(answer, b"HTTP/1.1 404");
    }

    // Dropped, a caller is let go and may come back; stopped, the port is free at once.
    let mut stream = call(port, &ours);
    read(&mut stream, header);
    shared.drops.fetch_add(1, Ordering::Relaxed);
    let mut rest = Vec::new();
    stream.read_to_end(&mut rest).unwrap();
    read(&mut call(port, &ours), header);
    // Stopped, it lets go of one that is connected and hasn't asked, long before its patience with it ends; one that
    // has begun to ask is answered.
    let mut spare = call(port, "");
    let mut halfway = call(port, "GET /mix.wav HTTP/1.1\r\n");
    drop(stop_card);
    assert_eq!(spare.read(&mut [0; 1]).unwrap(), 0);
    halfway.write_all(b"\r\n").unwrap();
    assert_eq!(read(&mut halfway, 9), b"HTTP/1.1 ");
    drop(spawn(port, 48_000, Out::to(Box::new(std::io::sink()))).unwrap());
}

#[test]
fn whoever_asks_as_the_mix_stops_is_answered() {
    let ours = |port| format!("GET /mix.wav HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n\r\n");
    for _ in 0..20 {
        let port = free_port();
        let listener = bind(port).unwrap();
        // They all wait to be let in when the mix stops.
        let mut callers: Vec<TcpStream> = (0..8).map(|_| call(port, &ours(port))).collect();
        let feed = Arc::new(FeedShared::new(port, Out::to(Box::new(std::io::sink()))));
        stop(&feed);
        callers::accept(listener, feed, Arc::new(Line::new()));
        for caller in &mut callers {
            assert_eq!(read(caller, 12), b"HTTP/1.1 503");
        }
    }
}
