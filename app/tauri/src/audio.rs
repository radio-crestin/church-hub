mod fader;
mod player;
mod smooth_seek;

use std::net::TcpListener;
use std::sync::Arc;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use system_volume::{Reading, SystemVolume};

pub use player::{AudioPlayer, AudioState};

#[derive(Deserialize)]
struct PlayRequest {
    path: String,
}

#[derive(Deserialize)]
struct SeekRequest {
    time: f64,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct StopRequest {
    /// How long the music takes to fade out; without it, it ends at once.
    fade_seconds: f64,
}

#[derive(Deserialize)]
struct VolumeRequest {
    level: f64,
}

#[derive(Deserialize)]
struct MuteRequest {
    muted: bool,
}

/// How long a request for the system's volume waits for it to change.
const SYSTEM_VOLUME_WAIT: Duration = Duration::from_secs(10);

/// The system's volume for the server: whether it can be followed here and,
/// where it can, what it is (`system_volume::Reading`).
#[derive(Serialize)]
struct SystemVolumeAnswer {
    supported: bool,
    level: Option<u8>,
    version: u64,
}

/// The installed app's port. The server's own default too, for `tauri dev`,
/// where the server runs apart from the shell.
const MUSIC_PORT: u16 = 3199;

/// Listens for this copy's server. Two copies on one computer each get a port
/// of their own: the second one finds 3199 taken and takes any free one, and a
/// review build always does, so it never holds the installed app's.
fn listen() -> std::io::Result<TcpListener> {
    let any_free = || TcpListener::bind(("127.0.0.1", 0));
    if crate::review::server_port().is_some() {
        return any_free();
    }
    TcpListener::bind(("127.0.0.1", MUSIC_PORT)).or_else(|_| any_free())
}

/// Starts the internal audio HTTP server for the sidecar to communicate with,
/// and says on which port; None when it can't listen.
pub fn start_audio_server(player: AudioPlayer) -> Option<u16> {
    let listener = listen()
        .map_err(|e| eprintln!("[audio-server] Failed to listen: {e}"))
        .ok()?;
    let port = listener.local_addr().ok()?.port();
    println!("[audio-server] Listening on 127.0.0.1:{port}");
    std::thread::spawn(move || {
        let system_volume = Arc::new(SystemVolume::new());

        for stream in listener.incoming() {
            let stream = match stream {
                Ok(s) => s,
                Err(_) => continue,
            };
            let player = player.clone();
            let system_volume = system_volume.clone();
            std::thread::spawn(move || {
                handle_http_request(stream, &player, system_volume.as_ref().as_ref());
            });
        }
    });
    Some(port)
}

/// Asks the system's volume; without one, says only whether it is supported.
fn answer_system_volume(
    system_volume: Option<&SystemVolume>,
    ask: impl FnOnce(&SystemVolume) -> Result<Reading, String>,
) -> (u16, String) {
    let reading = system_volume.and_then(|volume| {
        ask(volume)
            .map_err(|e| eprintln!("[audio-server] {e}"))
            .ok()
    });
    let answer = SystemVolumeAnswer {
        supported: system_volume.is_some(),
        level: reading.map(|r| r.level),
        version: reading.map_or(0, |r| r.version),
    };
    (200, serde_json::to_string(&answer).unwrap_or_default())
}

fn handle_http_request(
    mut stream: std::net::TcpStream,
    player: &AudioPlayer,
    system_volume: Option<&SystemVolume>,
) {
    use std::io::{Read, Write};

    let mut buf = [0u8; 8192];
    let n = match stream.read(&mut buf) {
        Ok(n) if n > 0 => n,
        _ => return,
    };

    let request = String::from_utf8_lossy(&buf[..n]);
    let first_line = request.lines().next().unwrap_or("");
    let parts: Vec<&str> = first_line.split_whitespace().collect();
    if parts.len() < 2 {
        return;
    }

    let method = parts[0];
    let path = parts[1];

    // Extract body for POST requests
    let body = request
        .find("\r\n\r\n")
        .map(|i| &request[i + 4..])
        .unwrap_or("");

    let (status, response_body) = match (method, path) {
        ("POST", "/play") => match serde_json::from_str::<PlayRequest>(body) {
            Ok(req) => match player.play_file(&req.path) {
                Ok(()) => (200, r#"{"ok":true}"#.to_string()),
                Err(e) => (500, format!(r#"{{"error":"{}"}}"#, e.replace('"', "\\\""))),
            },
            Err(e) => (400, format!(r#"{{"error":"Bad request: {}"}}"#, e)),
        },
        ("POST", "/pause") => {
            player.pause();
            (200, r#"{"ok":true}"#.to_string())
        }
        ("POST", "/resume") => {
            player.resume();
            (200, r#"{"ok":true}"#.to_string())
        }
        ("POST", "/stop") => {
            let request: StopRequest = serde_json::from_str(body).unwrap_or_default();
            player.stop(request.fade_seconds);
            (200, r#"{"ok":true}"#.to_string())
        }
        ("POST", "/seek") => match serde_json::from_str::<SeekRequest>(body) {
            Ok(req) => match player.seek(req.time) {
                Ok(()) => (200, r#"{"ok":true}"#.to_string()),
                Err(e) => (500, format!(r#"{{"error":"{}"}}"#, e.replace('"', "\\\""))),
            },
            Err(e) => (400, format!(r#"{{"error":"Bad request: {}"}}"#, e)),
        },
        ("POST", "/volume") => match serde_json::from_str::<VolumeRequest>(body) {
            Ok(req) => {
                player.set_volume(req.level);
                (200, r#"{"ok":true}"#.to_string())
            }
            Err(e) => (400, format!(r#"{{"error":"Bad request: {}"}}"#, e)),
        },
        ("POST", "/mute") => match serde_json::from_str::<MuteRequest>(body) {
            Ok(req) => {
                player.set_muted(req.muted);
                (200, r#"{"ok":true}"#.to_string())
            }
            Err(e) => (400, format!(r#"{{"error":"Bad request: {}"}}"#, e)),
        },
        ("GET", "/state") => {
            let state = player.get_state();
            let json = serde_json::to_string(&state).unwrap_or_default();
            (200, json)
        }
        ("GET", "/system-volume") => answer_system_volume(system_volume, SystemVolume::read),
        // Answers once somebody else changed it after that version, or after a while.
        ("GET", path) if path.starts_with("/system-volume?after=") => {
            let version = path["/system-volume?after=".len()..].parse().unwrap_or(0);
            answer_system_volume(system_volume, |volume| {
                volume.wait_for_change(version, SYSTEM_VOLUME_WAIT)
            })
        }
        ("POST", "/system-volume") => match serde_json::from_str::<VolumeRequest>(body) {
            Ok(req) => answer_system_volume(system_volume, |volume| {
                volume.set(req.level.round().clamp(0.0, 100.0) as u8)
            }),
            Err(e) => (400, format!(r#"{{"error":"Bad request: {}"}}"#, e)),
        },
        ("GET", "/health") => (200, r#"{"ok":true}"#.to_string()),
        _ => (404, r#"{"error":"Not found"}"#.to_string()),
    };

    let response = format!(
        "HTTP/1.1 {} {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        status,
        match status { 200 => "OK", 400 => "Bad Request", 404 => "Not Found", _ => "Internal Server Error" },
        response_body.len(),
        response_body
    );

    let _ = stream.write_all(response.as_bytes());
}
