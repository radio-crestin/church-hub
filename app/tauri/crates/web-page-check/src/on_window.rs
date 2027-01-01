//! What a window shows, as a person would see it.

use std::time::{Duration, Instant};
use tauri::WebviewWindow;

type Colour = [u8; 3];

/// Elsewhere than on Linux only on a test machine: on Windows its windows must be
/// on the screen (main.rs), and a Mac may ask its user for leave.
pub fn can_look() -> bool {
    cfg!(target_os = "linux") || std::env::var_os("CI").is_some()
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

/// The window alone, wherever it lies.
#[cfg(target_os = "macos")]
fn picture_of(window: &WebviewWindow) -> Result<Picture, String> {
    use objc2::runtime::AnyObject;
    use objc2_core_foundation::{CFRetained, CGPoint, CGRect, CGSize};
    use objc2_core_graphics::{
        CGBitmapContextCreate, CGColorSpace, CGContext, CGImage, CGImageAlphaInfo,
        CGImageByteOrderInfo,
    };
    use std::ptr::NonNull;
    /// CGWindowListCreateImage: a newer macOS may be without it.
    type TakeImage = unsafe extern "C" fn(CGRect, u32, u32, u32) -> *mut CGImage;
    const THIS_WINDOW: u32 = 1 << 3;
    const ITS_FRAME_ONLY: u32 = 1;

    let (sender, asked) = std::sync::mpsc::channel();
    let looked_at = window.clone();
    window
        .run_on_main_thread(move || {
            let number = looked_at.ns_window().ok().map(|window| {
                // SAFETY: Tauri's live NSWindow, on the main thread.
                let number: isize =
                    unsafe { objc2::msg_send![&*window.cast::<AnyObject>(), windowNumber] };
                number as u32
            });
            let _ = sender.send(number);
        })
        .map_err(|e| e.to_string())?;
    let number = asked
        .recv_timeout(Duration::from_secs(10))
        .map_err(|e| e.to_string())?
        .ok_or("no window")?;
    // SAFETY: the function as Core Graphics declares it; the picture is drawn
    // into memory that outlives the context.
    unsafe {
        let take = libc::dlsym(libc::RTLD_DEFAULT, c"CGWindowListCreateImage".as_ptr());
        if take.is_null() {
            return Err("this macOS takes no picture of a window".into());
        }
        let take: TakeImage = std::mem::transmute(take);
        let anywhere = CGRect::new(
            CGPoint::new(f64::INFINITY, f64::INFINITY),
            CGSize::new(0.0, 0.0),
        );
        let image = NonNull::new(take(anywhere, THIS_WINDOW, number, ITS_FRAME_ONLY))
            .map(|image| CFRetained::from_raw(image))
            .ok_or("the window could not be looked at")?;
        let (width, height) = (CGImage::width(Some(&image)), CGImage::height(Some(&image)));
        let mut data = vec![0u8; width * height * 4];
        let space = CGColorSpace::new_device_rgb();
        let info = CGImageAlphaInfo::PremultipliedLast.0 | CGImageByteOrderInfo::Order32Big.0;
        let context = CGBitmapContextCreate(
            data.as_mut_ptr().cast(),
            width,
            height,
            8,
            width * 4,
            space.as_deref(),
            info,
        );
        let all = CGRect::new(
            CGPoint::new(0.0, 0.0),
            CGSize::new(width as f64, height as f64),
        );
        CGContext::draw_image(context.as_deref(), all, Some(&image));
        drop(context);
        Ok(data
            .chunks(width * 4)
            .map(|row| {
                let pixels = row.chunks_exact(4);
                pixels.map(|pixel| [pixel[0], pixel[1], pixel[2]]).collect()
            })
            .collect())
    }
}

/// How much of the window is the page's green button, and how much is of the
/// page beside it (yellow): the rest is the app's own page.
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
    loop {
        let looks = parts_of(window)?;
        if looks.beside > 0.3 {
            return Ok(());
        }
        if Instant::now() > until {
            return Err(format!("the whole page is not seen again: {looks:?}"));
        }
        std::thread::sleep(Duration::from_millis(100));
    }
}

/// The window's pixels from top to bottom, through the page's green button.
#[cfg(target_os = "linux")]
fn look_at(window: &WebviewWindow) -> Result<Vec<Colour>, String> {
    let picture = picture_of(window)?;
    Ok(picture.iter().map(|row| row[100]).collect())
}

/// The page's field and its ground.
const fn is_beside([red, green, blue]: Colour) -> bool {
    red > 180 && green > 120 && blue < 110
}
pub const fn is_green([red, green, blue]: Colour) -> bool {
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

#[cfg(target_os = "linux")]
/// The app's page is as large as its window, also once that is made smaller: a
/// page larger than its window no longer draws what changes.
pub fn page_follows_its_window(window: &WebviewWindow) -> Result<(), String> {
    let whole = window.inner_size().map_err(|e| e.to_string())?;
    let smaller = tauri::PhysicalSize::new(whole.width * 3 / 4, whole.height * 3 / 4);
    for size in [smaller, whole] {
        window.set_size(size).map_err(|e| e.to_string())?;
        let asked = (size.width as i32, size.height as i32);
        let mut has = (0, 0);
        for _ in 0..50 {
            has = page_size(window)?;
            if has == asked {
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        if has != asked {
            return Err(format!("its window is {asked:?}, the app's page {has:?}"));
        }
    }
    Ok(())
}

#[cfg(target_os = "linux")]
fn page_size(window: &WebviewWindow) -> Result<(i32, i32), String> {
    use gtk::prelude::*;
    let (sender, size) = std::sync::mpsc::channel();
    window
        .with_webview(move |page| {
            let page = page.inner();
            let scale = page.scale_factor();
            let _ = sender.send((
                page.allocated_width() * scale,
                page.allocated_height() * scale,
            ));
        })
        .map_err(|e| e.to_string())?;
    size.recv_timeout(Duration::from_secs(10))
        .map_err(|e| e.to_string())
}
