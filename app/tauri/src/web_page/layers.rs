//! A web page and the app's page of one window: which of them lies over the
//! other, and where. Also run on its own, in each system's web view, by
//! crates/web-page-check.

use super::system;
use crate::page_area::LogicalRect;
use tauri::webview::WebviewBuilder;
use tauri::{Webview, Window};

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

/// Brings a page over the app's page, at `rect`.
pub fn uncover(page: &Webview, rect: LogicalRect) -> Result<(), String> {
    put(page, rect)
        .and_then(|()| system::uncover(page))
        .map_err(|e| e.to_string())
}

/// Moves a page, as it is, under the app's page of another window. Called on
/// the main thread: all of it in one turn of its loop, so neither page is ever
/// drawn on the way (on Linux the app's would be squeezed beside it).
pub fn move_covered(page: &Webview, window: &Window, rect: LogicalRect) -> tauri::Result<()> {
    page.reparent(window)?;
    if cfg!(target_os = "linux") {
        put(page, rect)?;
        system::cover(page)
    } else {
        system::cover(page)?;
        put(page, rect)
    }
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
