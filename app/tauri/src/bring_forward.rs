//! Puts one of the app's windows in front, restored if it was minimised.

use tauri::{Runtime, Window};

#[cfg(not(target_os = "linux"))]
pub fn bring_forward<R: Runtime>(window: &Window<R>) -> tauri::Result<()> {
    window.unminimize()?;
    window.set_focus()
}

/// GNOME leaves a minimised window mapped, so GTK's deiconify, all that Tauri's
/// `unminimize` does here, changes nothing: the window comes back when the
/// desktop is asked to activate it.
#[cfg(target_os = "linux")]
pub fn bring_forward<R: Runtime>(window: &Window<R>) -> tauri::Result<()> {
    use gtk::prelude::*;

    let forward = window.clone();
    window.run_on_main_thread(move || {
        if let Ok(window) = forward.gtk_window() {
            window.present_with_time(x11_time(&window));
        }
    })
}

/// The time as X11 counts it: asked with an older one than the person's last
/// click, the desktop only says that the app "is ready".
#[cfg(target_os = "linux")]
fn x11_time(window: &gtk::ApplicationWindow) -> u32 {
    use gtk::prelude::*;

    let x11 = window
        .window()
        .and_then(|w| w.downcast::<gdkx11::X11Window>().ok());
    x11.map_or(0, |w| gdkx11::functions::x11_get_server_time(&w))
}

/// For the app's pages, whose own `unminimize` and `setFocus` meet the same.
#[cfg(target_os = "linux")]
#[tauri::command]
pub fn bring_window_forward<R: Runtime>(
    app: tauri::AppHandle<R>,
    label: String,
) -> Result<(), String> {
    use tauri::Manager;

    let window = app.get_window(&label).ok_or("no such window")?;
    bring_forward(&window).map_err(|e| e.to_string())
}
