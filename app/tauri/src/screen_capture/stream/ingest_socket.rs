//! The websocket to the sidecar's ingest (a share's, a web page's): frames
//! go out as binary messages, the sidecar's control messages come back.

use super::messages::Control;
use super::Ingest;
use crate::screen_capture::log::{log, Level};
use std::io::ErrorKind;
use std::net::{SocketAddr, TcpStream};
use std::time::Duration;
use tungstenite::{Message, WebSocket};

const CONNECT_TIMEOUT: Duration = Duration::from_secs(2);
/// Reads only collect what already arrived; they never hold up a frame.
const READ_TIMEOUT: Duration = Duration::from_millis(1);
/// A loopback write this slow means the sidecar is stuck: reconnect.
const WRITE_TIMEOUT: Duration = Duration::from_secs(3);

pub struct IngestSocket {
    socket: WebSocket<TcpStream>,
}

impl IngestSocket {
    pub fn connect(port: u16, ingest: &Ingest) -> Result<IngestSocket, String> {
        let address = SocketAddr::from(([127, 0, 0, 1], port));
        let stream =
            TcpStream::connect_timeout(&address, CONNECT_TIMEOUT).map_err(|e| e.to_string())?;
        stream.set_nodelay(true).map_err(|e| e.to_string())?;
        // video=0: no H.264 here, so the screens show the MJPEG stream.
        let video = u8::from(super::h264::AVAILABLE);
        let Ingest { path, token } = ingest;
        let url = format!("ws://127.0.0.1:{port}{path}?token={token}&video={video}");
        let (socket, _) = tungstenite::client::client(url, stream)
            .map_err(|e| format!("ingest handshake: {e}"))?;
        socket
            .get_ref()
            .set_read_timeout(Some(READ_TIMEOUT))
            .map_err(|e| e.to_string())?;
        socket
            .get_ref()
            .set_write_timeout(Some(WRITE_TIMEOUT))
            .map_err(|e| e.to_string())?;
        Ok(IngestSocket { socket })
    }

    /// The control messages received since the last call.
    pub fn controls(&mut self) -> Result<Vec<Control>, String> {
        let mut controls = Vec::new();
        loop {
            match self.socket.read() {
                Ok(Message::Text(text)) => match serde_json::from_str(&text) {
                    Ok(control) => controls.push(control),
                    Err(e) => log(Level::Debug, &format!("unknown control {text}: {e}")),
                },
                Ok(Message::Close(_)) => return Err("the sidecar closed the stream".into()),
                Ok(_) => {}
                Err(tungstenite::Error::Io(e))
                    if matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) =>
                {
                    return Ok(controls)
                }
                Err(e) => return Err(e.to_string()),
            }
        }
    }

    pub fn send(&mut self, message: Vec<u8>) -> Result<(), String> {
        self.socket
            .send(Message::Binary(message.into()))
            .map_err(|e| e.to_string())
    }

    pub fn ping(&mut self) -> Result<(), String> {
        self.socket
            .send(Message::Ping(Vec::new().into()))
            .map_err(|e| e.to_string())
    }
}
