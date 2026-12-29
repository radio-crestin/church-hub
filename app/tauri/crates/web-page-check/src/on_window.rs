//! What a window shows, as a person would see it. Linux only: elsewhere the
//! check's windows lie where no screen is, and reading a screen asks for leave.

use gtk::prelude::*;
use std::sync::mpsc;
use std::time::{Duration, Instant};
use tauri::WebviewWindow;

type Colour = [u8; 3];

/// The window's pixels from top to bottom, through the page's green button.
fn look_at(window: &WebviewWindow) -> Result<Vec<Colour>, String> {
    let (sender, seen) = mpsc::channel();
    let looked_at = window.clone();
    window
        .run_on_main_thread(move || {
            let window = looked_at.gtk_window().ok().and_then(|it| it.window());
            let picture = window.and_then(|it| it.pixbuf(100, 0, 1, it.height()));
            let _ = sender.send(picture.map(|picture| {
                let bytes = picture.read_pixel_bytes();
                let rows = bytes.chunks(picture.rowstride() as usize);
                rows.map(|row| [row[0], row[1], row[2]]).collect()
            }));
        })
        .map_err(|e| e.to_string())?;
    seen.recv_timeout(Duration::from_secs(10))
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "the window could not be looked at".into())
}

const fn is_green([red, green, blue]: Colour) -> bool {
    green > 150 && red < 90 && blue < 90
}
const fn is_blue([red, green, blue]: Colour) -> bool {
    blue > 120 && red < 60 && green < 90
}

/// Shows a hidden window: for a second, as it opens, the page is never seen there.
pub fn opens_without_the_page(window: &WebviewWindow) -> Result<(), String> {
    window.show().map_err(|e| e.to_string())?;
    let shown = Instant::now();
    while shown.elapsed() < Duration::from_secs(1) {
        let green = look_at(window)?
            .iter()
            .filter(|row| is_green(**row))
            .count();
        if green > 0 {
            let after = shown.elapsed().as_millis();
            return Err(format!(
                "the page is seen in a window that opens (in {green} rows, {after} ms after it is shown)"
            ));
        }
    }
    Ok(())
}

/// Until the page is seen in its window, or (`page_seen` false) nothing but the
/// app's own blue page, and stays so.
pub fn waits_for(window: &WebviewWindow, page_seen: bool) -> Result<(), String> {
    let mut rows = Vec::new();
    let mut held = 0;
    for _ in 0..60 {
        rows = look_at(window)?;
        let as_asked = if page_seen {
            rows.iter().any(|row| is_green(*row))
        } else {
            rows.iter().all(|row| is_blue(*row))
        };
        held = if as_asked { held + 1 } else { 0 };
        if held == 4 {
            return Ok(());
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    let green = rows.iter().filter(|row| is_green(**row)).count();
    Err(format!(
        "{} (green in {green} of {} rows)",
        if page_seen {
            "the page is not seen in its window"
        } else {
            "the app's page is not whole in its window"
        },
        rows.len()
    ))
}
