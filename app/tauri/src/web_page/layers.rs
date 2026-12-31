//! A web page and the app's page of one window: which of them lies over the
//! other, and where. Also run on its own, in each system's web view, by
//! crates/web-page-check.

use super::section::{Lies, View, NOTHING};
use super::system;
use crate::page_area::LogicalRect;
use std::sync::mpsc;
use std::time::Duration;
use tauri::webview::WebviewBuilder;
use tauri::{Manager, Webview, Window};

/// A page that is busy draws late.
const DRAWN_WITHIN: Duration = Duration::from_secs(2);
/// From a picture of a page to the same on its window.
const A_FRAME: Duration = Duration::from_millis(50);

/// Adds a page under the app's page of a window; it is never seen on the way.
pub fn add_covered(
    window: &Window,
    page: WebviewBuilder<tauri::Wry>,
    rect: LogicalRect,
) -> Result<Webview, String> {
    #[cfg(target_os = "linux")]
    {
        tauri::async_runtime::block_on(crate::page_overlay::add_page_under(window, page, rect))
    }
    #[cfg(not(target_os = "linux"))]
    {
        // Added outside the window, covered, then moved into place.
        let outside = tauri::LogicalPosition::new(-rect.width - 10_000.0, 0.0);
        let page = window
            .add_child(page, outside, rect.size())
            .map_err(|e| e.to_string())?;
        cover(&page)?;
        page.set_position(rect.position())
            .map_err(|e| e.to_string())?;
        Ok(page)
    }
}

/// Puts a page back under the app's page of its window.
pub fn cover(page: &Webview) -> Result<(), String> {
    system::cover(page).map_err(|e| e.to_string())
}

/// Brings a page over the app's page, as `now` says.
pub fn uncover(
    page: &Webview,
    before: &View,
    now: &View,
    is_last: impl Fn() -> bool + Send + 'static,
) -> Result<(), String> {
    change(page, before, now, is_last)
        .and_then(|()| system::uncover(page))
        .map_err(|e| e.to_string())
}

/// Shows a page as `now` says, where it lies. A section is seen only once the
/// page is drawn for it, so nothing beside it ever is; `is_last` says whether
/// this is still how the page is to be shown by then.
pub fn change(
    page: &Webview,
    before: &View,
    now: &View,
    is_last: impl Fn() -> bool + Send + 'static,
) -> tauri::Result<()> {
    let lies = now.lies();
    if before.section.is_none() && now.section.is_none() {
        if before.zoom != now.zoom {
            page.set_zoom(now.zoom)?;
        }
        return put(page, now.place);
    }
    if before.lies() == lies {
        return Ok(());
    }
    lay_unseen(page, lies, is_last)
}

/// Moves a page, as it is, under the app's page of another window. Called on
/// the main thread: all of it in one turn of its loop, so neither page is ever
/// drawn on the way (on Linux the app's would be squeezed beside it).
pub fn move_covered(
    page: &Webview,
    window: &Window,
    now: &View,
    is_last: impl Fn() -> bool + Send + 'static,
) -> tauri::Result<()> {
    page.reparent(window)?;
    if cfg!(not(target_os = "linux")) {
        system::cover(page)?;
    }
    match now.section {
        Some(_) => lay_unseen(page, now.lies(), is_last)?,
        None => put(page, now.place)?,
    }
    if cfg!(target_os = "linux") {
        system::cover(page)?;
    }
    Ok(())
}

fn put(page: &Webview, rect: LogicalRect) -> tauri::Result<()> {
    #[cfg(target_os = "linux")]
    {
        crate::page_overlay::place_page(page, rect)
    }
    #[cfg(not(target_os = "linux"))]
    {
        page.set_position(rect.position())?;
        page.set_size(rect.size())
    }
}

/// Lays a page anew with nothing of it seen until it is drawn there.
fn lay_unseen(
    page: &Webview,
    lies: Lies,
    is_last: impl Fn() -> bool + Send + 'static,
) -> tauri::Result<()> {
    system::show_part(page, Some(NOTHING))?;
    system::put_zoomed(page, lies.page, lies.zoom)?;
    let page = page.clone();
    std::thread::spawn(move || {
        while is_last() {
            if !is_drawn(&page, lies.page) {
                continue;
            }
            std::thread::sleep(A_FRAME);
            let app = page.app_handle().clone();
            // Where the next change would come from: never over it.
            let _ = app.run_on_main_thread(move || {
                if !is_last() {
                    return;
                }
                if let Err(e) = system::show_part(&page, lies.seen) {
                    println!("[web-page] its section is not shown: {e}");
                }
            });
            return;
        }
    });
    Ok(())
}

/// Whether a page has drawn itself at its new size. Waits for its picture.
fn is_drawn(page: &Webview, at: LogicalRect) -> bool {
    let (sender, taken) = mpsc::channel();
    let asked = system::take_picture(page, 0, true, move |picture| {
        let _ = sender.send(picture);
    });
    let picture = match asked {
        Ok(()) => taken.recv_timeout(DRAWN_WITHIN).ok().flatten(),
        Err(_) => None,
    };
    let scale = page.window().scale_factor().unwrap_or(1.0);
    let is_new =
        picture.is_some_and(|picture| (f64::from(picture.width) - at.width * scale).abs() < 2.0);
    if !is_new {
        std::thread::sleep(A_FRAME);
    }
    is_new
}
