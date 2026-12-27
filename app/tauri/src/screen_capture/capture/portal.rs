//! Linux on Wayland: no app may look at the screen by itself. The desktop
//! asks the person which screen or window to share (its ScreenCast portal)
//! and hands the chosen one over as a PipeWire stream. X11 has no such
//! question: the app lists the sources and uses the polling fallback.

use super::end_signal::EndSignal;
use super::Capture;
use crate::linux_desktop::on_wayland;
use crate::screen_capture::frame_hub::FrameHub;
use crate::screen_capture::log::{log, Level};
use ashpd::desktop::screencast::{CursorMode, Screencast, SelectSourcesOptions, SourceType};
use ashpd::desktop::{ResponseError, Session};
use futures_util::StreamExt;
use parking_lot::Mutex;
use pipewire::channel::Sender;
use std::os::fd::OwnedFd;
use std::sync::Arc;
use tauri::async_runtime::{spawn, JoinHandle};

/// What the person chose, until the share starts.
struct Chosen {
    session: Session<Screencast>,
    node: u32,
    remote: OwnedFd,
}

static CHOSEN: Mutex<Option<Chosen>> = Mutex::new(None);

/// Whether the person chose something to share (false: they said no); None
/// where the desktop has no such question.
#[tauri::command]
pub async fn screen_capture_ask_desktop() -> Result<Option<bool>, String> {
    if !on_wayland() {
        return Ok(None);
    }
    let Ok(portal) = Screencast::new().await else {
        return Ok(None);
    };
    let Ok(cursors) = portal.available_cursor_modes().await else {
        return Ok(None);
    };
    match ask(&portal, cursors.contains(CursorMode::EMBEDDED)).await {
        Ok(chosen) => {
            forget();
            *CHOSEN.lock() = Some(chosen);
            Ok(Some(true))
        }
        Err(ashpd::Error::Response(ResponseError::Cancelled)) => Ok(Some(false)),
        Err(e) => Err(e.to_string()),
    }
}

/// Lets go of a choice no share started with, or the desktop goes on saying
/// that the screen is shared.
pub fn forget() {
    if let Some(unused) = CHOSEN.lock().take() {
        spawn(async move { unused.session.close().await });
    }
}

async fn ask(portal: &Screencast, show_pointer: bool) -> Result<Chosen, ashpd::Error> {
    let session = portal.create_session(Default::default()).await?;
    let sources = SelectSourcesOptions::default()
        .set_sources(SourceType::MONITOR | SourceType::WINDOW)
        .set_cursor_mode(show_pointer.then_some(CursorMode::EMBEDDED));
    portal.select_sources(&session, sources).await?;
    let answer = portal
        .start(&session, None, Default::default())
        .await?
        .response()?;
    let stream = answer.streams().first().ok_or(ashpd::Error::NoResponse)?;
    Ok(Chosen {
        node: stream.pipe_wire_node_id(),
        remote: portal
            .open_pipe_wire_remote(&session, Default::default())
            .await?,
        session,
    })
}

struct PortalCapture {
    session: Arc<Session<Screencast>>,
    watching: JoinHandle<()>,
    quit: Sender<()>,
    hub: Arc<FrameHub>,
    end: EndSignal,
}

impl Capture for PortalCapture {
    fn stop(self: Box<Self>) {
        self.end.disarm();
        self.watching.abort();
        let _ = self.quit.send(());
        self.hub.clear();
        spawn(async move { self.session.close().await });
    }
}

/// Captures what the person chose when last asked.
pub fn start(fps: u32, hub: Arc<FrameHub>, end: EndSignal) -> Result<Box<dyn Capture>, String> {
    let Chosen {
        session,
        node,
        remote,
    } = CHOSEN.lock().take().ok_or("nothing was chosen to share")?;
    let session = Arc::new(session);
    let (quit, quitting) = pipewire::channel::channel();
    let (recorded, ended) = (hub.clone(), end.clone());
    std::thread::Builder::new()
        .name("screen-capture-pipewire".into())
        .spawn(move || {
            if let Err(e) = super::pipewire_stream::record(node, remote, fps, &recorded, quitting) {
                log(Level::Error, &format!("PipeWire: {e}"));
            }
            recorded.clear();
            ended.raise("the screencast ended".into());
        })
        .map_err(|e| format!("spawn PipeWire thread: {e}"))?;
    // "Stop sharing" in the desktop's own bar, or the window was closed.
    let (watched, closed) = (session.clone(), quit.clone());
    let watching = spawn(async move {
        if let Ok(mut closing) = watched.receive_closed().await {
            closing.next().await;
        }
        let _ = closed.send(());
    });
    Ok(Box::new(PortalCapture {
        session,
        watching,
        quit,
        hub,
        end,
    }))
}
