//! Keys that work from any program, on a Wayland desktop. No app may listen
//! for them there: Church Hub asks the desktop (its GlobalShortcuts portal),
//! which shows them once for the user to allow, and remembers. On an X11
//! desktop the global-shortcut plugin holds them, as on Windows and Mac.

mod trigger;

use super::menu_entry::APP_ID;
use ashpd::desktop::global_shortcuts::{GlobalShortcuts, NewShortcut};
use ashpd::desktop::Session;
use futures_util::StreamExt;
use serde::Deserialize;
use tauri::async_runtime::{spawn, JoinHandle, Mutex};
use tauri::{AppHandle, Emitter, State};
use trigger::trigger;

/// Sent to the page with the shortcut pressed, as the page wrote it.
const PRESSED: &str = "system-key";

/// A shortcut, and what the desktop's window says it does.
#[derive(Deserialize)]
pub struct SystemKey {
    shortcut: String,
    description: String,
}

#[derive(Default)]
pub struct SystemKeys(Mutex<Held>);

#[derive(Default)]
struct Held {
    asked: Vec<String>,
    granted: Vec<String>,
    session: Option<(Session<GlobalShortcuts>, JoinHandle<()>)>,
}

/// Tells the portal which app this is, by its menu entry; before any other
/// call to it. Without an entry (a build of the code) or on an older portal
/// the desktop decides what to call the app, or refuses it.
pub fn introduce_app() {
    spawn(async {
        let id = APP_ID.parse().expect("a valid app id");
        if let Err(err) = ashpd::register_host_app(id).await {
            println!("[keys] the desktop portal doesn't know the app: {err}");
        }
    });
}

/// Holds exactly `keys` through the desktop, and answers with those it
/// granted; None on an X11 desktop, where nobody has to be asked. The same
/// keys again are not asked again, however the user answered or whatever
/// language describes them now.
#[tauri::command]
pub async fn hold_system_keys(
    app: AppHandle,
    state: State<'_, SystemKeys>,
    keys: Vec<SystemKey>,
) -> Result<Option<Vec<String>>, String> {
    if !on_wayland() {
        return Ok(None);
    }
    // Kept while the desktop asks the user, so a second call gets their answer.
    let mut held = state.0.lock().await;
    if held.asked.iter().eq(keys.iter().map(|key| &key.shortcut)) {
        return Ok(Some(held.granted.clone()));
    }
    if let Some((session, listening)) = held.session.take() {
        listening.abort();
        let _ = session.close().await;
    }
    held.granted.clear();
    if !keys.is_empty() {
        match ask(&app, &keys).await {
            Ok((granted, session, listening)) => {
                held.granted = granted;
                held.session = Some((session, listening));
            }
            Err(err) => println!("[keys] the desktop gave none: {err}"),
        }
    }
    held.asked = keys.into_iter().map(|key| key.shortcut).collect();
    Ok(Some(held.granted.clone()))
}

fn on_wayland() -> bool {
    std::env::var_os("WAYLAND_DISPLAY").is_some_and(|display| !display.is_empty())
}

async fn ask(
    app: &AppHandle,
    keys: &[SystemKey],
) -> ashpd::Result<(Vec<String>, Session<GlobalShortcuts>, JoinHandle<()>)> {
    let portal = GlobalShortcuts::new().await?;
    let session = portal.create_session(Default::default()).await?;
    let mut pressed = portal.receive_activated().await?;
    let asked: Vec<NewShortcut> = keys
        .iter()
        .map(|key| {
            NewShortcut::new(&key.shortcut, &key.description)
                .preferred_trigger(trigger(&key.shortcut).as_deref())
        })
        .collect();
    let answer = portal
        .bind_shortcuts(&session, &asked, None, Default::default())
        .await
        .and_then(|request| request.response());
    let granted = match answer {
        Ok(answer) => answer.shortcuts().iter().map(|s| s.id().into()).collect(),
        Err(refused) => {
            let _ = session.close().await;
            return Err(refused);
        }
    };

    let app = app.clone();
    let listening = spawn(async move {
        while let Some(key) = pressed.next().await {
            let _ = app.emit(PRESSED, key.shortcut_id());
        }
    });
    Ok((granted, session, listening))
}
