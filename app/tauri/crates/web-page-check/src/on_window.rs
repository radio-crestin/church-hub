//! What a window shows, as a person would see it. Not on a Mac: the check's
//! windows lie where no screen is, and reading a screen asks for leave.

use std::time::{Duration, Instant};
use tauri::WebviewWindow;

type Colour = [u8; 3];

/// On Windows only where the check's windows are on the screen (main.rs).
pub fn can_look() -> bool {
    cfg!(target_os = "linux") || (cfg!(windows) && crate::place_of_windows() >= 0.0)
}

/// Its rows of pixels.
type Picture = Vec<Vec<Colour>>;

#[cfg(target_os = "linux")]
fn picture_of(window: &WebviewWindow) -> Result<Picture, String> {
    use gtk::prelude::*;
    let (sender, seen) = std::sync::mpsc::channel();
    let looked_at = window.clone();
    window
        .run_on_main_thread(move || {
            let window = looked_at.gtk_window().ok().and_then(|it| it.window());
            let picture = window.and_then(|it| it.pixbuf(0, 0, it.width(), it.height()));
            let _ = sender.send(picture.map(|picture| {
                let bytes = picture.read_pixel_bytes();
                let channels = picture.n_channels() as usize;
                let width = picture.width() as usize * channels;
                bytes
                    .chunks(picture.rowstride() as usize)
                    .map(|row| {
                        let pixels = row[..width].chunks_exact(channels);
                        pixels.map(|pixel| [pixel[0], pixel[1], pixel[2]]).collect()
                    })
                    .collect()
            }));
        })
        .map_err(|e| e.to_string())?;
    seen.recv_timeout(Duration::from_secs(10))
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "the window could not be looked at".into())
}

#[cfg(windows)]
fn picture_of(window: &WebviewWindow) -> Result<Picture, String> {
    use windows::Win32::Foundation::{HWND, POINT};
    use windows::Win32::Graphics::Gdi::{
        BitBlt, ClientToScreen, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject,
        GetDC, GetDIBits, ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, DIB_RGB_COLORS,
        SRCCOPY,
    };
    let size = window.inner_size().map_err(|e| e.to_string())?;
    let (width, height) = (size.width as i32, size.height as i32);
    let mut pixels = vec![0u8; (width * height * 4) as usize];
    let mut how = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: width,
            // From the top down.
            biHeight: -height,
            biPlanes: 1,
            biBitCount: 32,
            ..Default::default()
        },
        ..Default::default()
    };
    let window = HWND(window.hwnd().map_err(|e| e.to_string())?.0 as _);
    // SAFETY: what is made here is let go of here; the pixels hold the picture.
    unsafe {
        let mut at = POINT::default();
        let _ = ClientToScreen(window, &mut at);
        let screen = GetDC(None);
        let memory = CreateCompatibleDC(Some(screen));
        let bitmap = CreateCompatibleBitmap(screen, width, height);
        let before = SelectObject(memory, bitmap.into());
        let copied = BitBlt(
            memory,
            0,
            0,
            width,
            height,
            Some(screen),
            at.x,
            at.y,
            SRCCOPY,
        );
        SelectObject(memory, before);
        GetDIBits(
            memory,
            bitmap,
            0,
            height as u32,
            Some(pixels.as_mut_ptr().cast()),
            &mut how,
            DIB_RGB_COLORS,
        );
        let _ = DeleteObject(bitmap.into());
        let _ = DeleteDC(memory);
        ReleaseDC(None, screen);
        copied.map_err(|e| e.to_string())?;
    }
    Ok(pixels
        .chunks(width as usize * 4)
        .map(|row| {
            let pixels = row.chunks_exact(4);
            pixels.map(|pixel| [pixel[2], pixel[1], pixel[0]]).collect()
        })
        .collect())
}

#[cfg(target_os = "macos")]
fn picture_of(_: &WebviewWindow) -> Result<Picture, String> {
    Err("nobody looks at a Mac's screen here".into())
}

/// How much of the window is the page's green button, and how much is of the
/// page beside it (light): the rest is the app's own page.
#[derive(Debug)]
pub struct Parts {
    pub green: f64,
    pub beside: f64,
}

pub fn parts_of(window: &WebviewWindow) -> Result<Parts, String> {
    let picture = picture_of(window)?;
    let all = picture.iter().map(Vec::len).sum::<usize>() as f64;
    let part = |is: fn(Colour) -> bool| {
        let pixels = picture.iter().flatten();
        pixels.filter(|pixel| is(**pixel)).count() as f64 / all
    };
    Ok(Parts {
        green: part(is_green),
        beside: part(is_beside),
    })
}

/// Until the page is seen beside its button too.
pub fn waits_for_beside(window: &WebviewWindow) -> Result<(), String> {
    let until = Instant::now() + Duration::from_secs(20);
    while Instant::now() < until {
        if parts_of(window)?.beside > 0.3 {
            return Ok(());
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    Err("the whole page is not seen again".into())
}

/// The window's pixels from top to bottom, through the page's green button.
#[cfg(target_os = "linux")]
fn look_at(window: &WebviewWindow) -> Result<Vec<Colour>, String> {
    let picture = picture_of(window)?;
    Ok(picture.iter().map(|row| row[100]).collect())
}

/// The page's field and its ground.
const fn is_beside([red, green, blue]: Colour) -> bool {
    red > 200 && green > 200 && blue > 200
}
const fn is_green([red, green, blue]: Colour) -> bool {
    green > 150 && red < 90 && blue < 90
}
#[cfg(target_os = "linux")]
const fn is_blue([red, green, blue]: Colour) -> bool {
    blue > 120 && red < 60 && green < 90
}

#[cfg(target_os = "linux")]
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

#[cfg(target_os = "linux")]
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
