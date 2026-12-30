//! The link to the sidecar: it says what to open and what to do, this app says
//! how the pages are doing. Whoever holds the token may make the app open web
//! pages, so the app makes it itself, new on each start, and gives it to the
//! sidecar alone, in its environment (server.rs).

use super::messages::{Command, Report};
use super::{open_page, WebPages};
use crate::domain::AppState;
use std::io::ErrorKind;
use std::net::{SocketAddr, TcpStream};
use std::sync::mpsc::{channel, Receiver};
use std::sync::OnceLock;
use std::time::Duration;
use tauri::{AppHandle, Manager};
use tungstenite::{Message, WebSocket};

/// The sidecar takes it out of its environment (shellLink.ts).
pub const TOKEN_VARIABLE: &str = "CHURCH_HUB_SHELL_TOKEN";

const CONNECT_TIMEOUT: Duration = Duration::from_secs(2);
const RECONNECT_AFTER: Duration = Duration::from_secs(2);
/// How long a read waits before the pages' reports are sent.
const READ_WAIT: Duration = Duration::from_millis(15);
const IDLE_READ_WAIT: Duration = Duration::from_millis(500);

/// This start's token. A development app, whose server starts on its own, takes
/// the one both were given.
pub fn token() -> &'static str {
    static TOKEN: OnceLock<String> = OnceLock::new();
    TOKEN.get_or_init(|| {
        std::env::var(TOKEN_VARIABLE)
            .ok()
            .filter(|token| cfg!(debug_assertions) && !token.is_empty())
            .unwrap_or_else(|| uuid::Uuid::new_v4().to_string())
    })
}

/// Keeps the app linked to its sidecar, for as long as it runs.
pub fn start(app: AppHandle) {
    let spawned = std::thread::Builder::new()
        .name("web-page-link".into())
        .spawn(move || loop {
            if let Err(e) = follow(&app) {
                println!("[web-page] link: {e}");
            }
            app.state::<WebPages>().report_to(None);
            open_page::close_all(&app);
            std::thread::sleep(RECONNECT_AFTER);
        });
    if let Err(e) = spawned {
        println!("[web-page] no web pages on the screens: {e}");
    }
}

fn connect(port: u16) -> Result<WebSocket<TcpStream>, String> {
    let address = SocketAddr::from(([127, 0, 0, 1], port));
    let stream =
        TcpStream::connect_timeout(&address, CONNECT_TIMEOUT).map_err(|e| e.to_string())?;
    stream.set_nodelay(true).map_err(|e| e.to_string())?;
    let url = format!(
        "ws://127.0.0.1:{port}/api/web-pages/shell?token={}",
        token()
    );
    // The token never goes in a log, and the address holds it.
    let (socket, _) = tungstenite::client::client(url, stream)
        .map_err(|_| "the server does not take it".to_string())?;
    Ok(socket)
}

fn follow(app: &AppHandle) -> Result<(), String> {
    let port = app.state::<AppState>().server_port;
    let Ok(mut socket) = connect(port) else {
        // Still starting, or an older server: tried again quietly.
        return Ok(());
    };
    let (sender, reports) = channel::<Report>();
    let pages = app.state::<WebPages>();
    pages.report_to(Some(sender));
    println!("[web-page] linked to the server");
    loop {
        let wait = if pages.any_open() {
            READ_WAIT
        } else {
            IDLE_READ_WAIT
        };
        socket
            .get_ref()
            .set_read_timeout(Some(wait))
            .map_err(|e| e.to_string())?;
        match socket.read() {
            Ok(Message::Text(text)) => take(app, &text),
            Ok(Message::Close(_)) => return Ok(()),
            Ok(_) => {}
            Err(tungstenite::Error::Io(e))
                if matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) => {}
            Err(e) => return Err(e.to_string()),
        }
        send_reports(&mut socket, &reports)?;
    }
}

fn take(app: &AppHandle, text: &str) {
    let command = match serde_json::from_str::<Command>(text) {
        Ok(command) => command,
        Err(e) => return println!("[web-page] unknown command: {e}"),
    };
    let opens = match &command {
        Command::Open { page, .. } => Some(page.clone()),
        _ => None,
    };
    if let Err(e) = open_page::run(app, command) {
        println!("[web-page] {e}");
        if let Some(page) = opens {
            app.state::<WebPages>().report(Report {
                page,
                gone: true,
                ..Report::default()
            });
        }
    }
}

fn send_reports(
    socket: &mut WebSocket<TcpStream>,
    reports: &Receiver<Report>,
) -> Result<(), String> {
    for report in reports.try_iter() {
        let text = serde_json::to_string(&report).map_err(|e| e.to_string())?;
        socket
            .send(Message::Text(text.into()))
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}
