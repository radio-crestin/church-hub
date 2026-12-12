//! Windows: GDI draws each source straight into a thumbnail-sized bitmap
//! (StretchBlt, HALFTONE averaging), each on its own thread so a hung app's
//! window only holds its own.

use super::data_url::jpeg_data_url;
use super::{Found, Target, THUMB_SIZE};
use crate::screen_capture::frame::PixelFormat;
use crate::screen_capture::log::{log, Level};
use crate::screen_capture::source_id::SourceId;
use crate::screen_capture::stream::scale::fit_even;
use std::sync::mpsc;
use windows::Win32::Foundation::{HWND, RECT};
use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_EXTENDED_FRAME_BOUNDS};
use windows::Win32::Graphics::Gdi::{
    CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC, GetDIBits,
    GetMonitorInfoW, GetWindowDC, ReleaseDC, SelectObject, SetBrushOrgEx, SetStretchBltMode,
    StretchBlt, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HALFTONE, HBITMAP, HDC,
    HMONITOR, MONITORINFO, SRCCOPY,
};
use windows::Win32::Storage::Xps::{PrintWindow, PRINT_WINDOW_FLAGS};
use windows::Win32::UI::WindowsAndMessaging::GetWindowRect;
use windows_capture::{monitor::Monitor, window::Window};

/// PrintWindow's PW_RENDERFULLCONTENT: also draws DirectX and browser content.
const RENDER_FULL_CONTENT: PRINT_WINDOW_FLAGS = PRINT_WINDOW_FLAGS(2);

/// A screen or window handle, as a number so it may cross threads.
#[derive(Clone, Copy)]
enum Handle {
    Monitor(isize),
    Window(isize),
}

pub fn capture_all(targets: &[Target], tx: &mpsc::Sender<Found>) {
    let monitors = Monitor::enumerate().unwrap_or_default();
    let windows = Window::enumerate().unwrap_or_default();
    for target in targets {
        // xcap's ids are the HMONITOR / HWND truncated to 32 bits.
        let handle = match target.source {
            SourceId::Monitor(id) => monitors
                .iter()
                .find(|m| m.as_raw_hmonitor() as usize as u32 == id)
                .map(|m| Handle::Monitor(m.as_raw_hmonitor() as isize)),
            SourceId::Window(id) => windows
                .iter()
                .find(|w| w.as_raw_hwnd() as usize as u32 == id)
                .map(|w| Handle::Window(w.as_raw_hwnd() as isize)),
        };
        let (source, tx) = (target.source, tx.clone());
        let spawned = std::thread::Builder::new()
            .name("screen-capture-thumbnail".into())
            .spawn(move || {
                let url = handle.and_then(thumbnail);
                if url.is_none() {
                    log(Level::Debug, &format!("no thumbnail of {source}"));
                }
                let _ = tx.send((source, url));
            });
        if let Err(e) = spawned {
            log(Level::Error, &format!("spawn thumbnail thread: {e}"));
        }
    }
}

fn thumbnail(handle: Handle) -> Option<String> {
    let (pixels, width, height) = match handle {
        Handle::Monitor(raw) => monitor_pixels(HMONITOR(raw as *mut _))?,
        Handle::Window(raw) => window_pixels(HWND(raw as *mut _))?,
    };
    jpeg_data_url(&pixels, PixelFormat::Bgra, width, height)
}

fn monitor_pixels(monitor: HMONITOR) -> Option<(Vec<u8>, u32, u32)> {
    let mut info = MONITORINFO {
        cbSize: std::mem::size_of::<MONITORINFO>() as u32,
        ..Default::default()
    };
    if !unsafe { GetMonitorInfoW(monitor, &mut info) }.as_bool() {
        return None;
    }
    let screen = unsafe { GetDC(None) };
    let pixels = shrink(screen, info.rcMonitor);
    unsafe { ReleaseDC(None, screen) };
    pixels
}

/// The window as it draws itself (PrintWindow: even when covered), without
/// the invisible resize border DWM adds around it.
fn window_pixels(window: HWND) -> Option<(Vec<u8>, u32, u32)> {
    let mut outer = RECT::default();
    unsafe { GetWindowRect(window, &mut outer) }.ok()?;
    let mut frame = RECT::default();
    unsafe {
        DwmGetWindowAttribute(
            window,
            DWMWA_EXTENDED_FRAME_BOUNDS,
            &mut frame as *mut RECT as *mut _,
            std::mem::size_of::<RECT>() as u32,
        )
    }
    .ok()?;
    let (width, height) = (outer.right - outer.left, outer.bottom - outer.top);
    if width <= 0 || height <= 0 {
        return None;
    }
    unsafe {
        let window_dc = GetWindowDC(Some(window));
        let full = CreateCompatibleDC(Some(window_dc));
        let bitmap = CreateCompatibleBitmap(window_dc, width, height);
        let previous = SelectObject(full, bitmap.into());
        let drawn = PrintWindow(window, full, RENDER_FULL_CONTENT).as_bool()
            || PrintWindow(window, full, PRINT_WINDOW_FLAGS(0)).as_bool();
        let visible = RECT {
            left: frame.left - outer.left,
            top: frame.top - outer.top,
            right: frame.right - outer.left,
            bottom: frame.bottom - outer.top,
        };
        let pixels = if drawn { shrink(full, visible) } else { None };
        SelectObject(full, previous);
        let _ = DeleteObject(bitmap.into());
        let _ = DeleteDC(full);
        ReleaseDC(Some(window), window_dc);
        pixels
    }
}

/// `area` of `source`, averaged down to thumbnail size: packed BGRA pixels.
fn shrink(source: HDC, area: RECT) -> Option<(Vec<u8>, u32, u32)> {
    let (width, height) = (area.right - area.left, area.bottom - area.top);
    if width <= 0 || height <= 0 {
        return None;
    }
    let (w, h) = fit_even((width as u32, height as u32), THUMB_SIZE);
    unsafe {
        let small = CreateCompatibleDC(Some(source));
        let bitmap = CreateCompatibleBitmap(source, w as i32, h as i32);
        let previous = SelectObject(small, bitmap.into());
        SetStretchBltMode(small, HALFTONE);
        let _ = SetBrushOrgEx(small, 0, 0, None);
        let drawn = StretchBlt(
            small,
            0,
            0,
            w as i32,
            h as i32,
            Some(source),
            area.left,
            area.top,
            width,
            height,
            SRCCOPY,
        )
        .as_bool();
        SelectObject(small, previous);
        let pixels = if drawn {
            read_bgra(small, bitmap, w, h)
        } else {
            None
        };
        let _ = DeleteObject(bitmap.into());
        let _ = DeleteDC(small);
        pixels.map(|p| (p, w, h))
    }
}

/// The bitmap's pixels, top row first (it must not be selected into a DC).
fn read_bgra(dc: HDC, bitmap: HBITMAP, width: u32, height: u32) -> Option<Vec<u8>> {
    let mut info = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: width as i32,
            biHeight: -(height as i32),
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB.0,
            ..Default::default()
        },
        ..Default::default()
    };
    let mut pixels = vec![0u8; (width * height * 4) as usize];
    let rows = unsafe {
        GetDIBits(
            dc,
            bitmap,
            0,
            height,
            Some(pixels.as_mut_ptr().cast()),
            &mut info,
            DIB_RGB_COLORS,
        )
    };
    (rows == height as i32).then_some(pixels)
}
