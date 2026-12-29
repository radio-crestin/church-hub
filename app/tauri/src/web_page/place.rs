//! Where a web page lies: in the main screen's projector window, under the
//! app's own page there until the screens show it, so it is loaded and running
//! by then. Hidden it would stop. With no projector window open it lies under
//! the main window's page, at the main screen's size.

use super::{label, system, WebPages};
use crate::main_window::MAIN_WINDOW_LABEL;
use crate::page_area::{host_rect, page_area_in_window, LogicalRect, PageArea};
use tauri::webview::WebviewBuilder;
use tauri::{AppHandle, Manager, Webview, Window};

/// The window a page goes in, and its place there.
fn find_place(
    app: &AppHandle,
    windows: &[String],
    (width, height): (f64, f64),
) -> Result<(Window, LogicalRect), String> {
    let projector = windows.iter().find_map(|label| app.get_window(label));
    if let Some(window) = projector {
        let page = app.get_webview(window.label());
        let rect = page.map(|page| host_rect(&page)).transpose()?;
        if let Some(rect) = rect.filter(|rect| rect.width >= 1.0 && rect.height >= 1.0) {
            return Ok((window, rect));
        }
    }
    let main = app
        .get_window(MAIN_WINDOW_LABEL)
        .ok_or("the main window is not open")?;
    Ok((
        main,
        LogicalRect {
            x: 0.0,
            y: 0.0,
            width,
            height,
        },
    ))
}

/// Adds a page under the app's page of its window; it is never seen on the way.
pub fn add_covered(
    app: &AppHandle,
    page: WebviewBuilder<tauri::Wry>,
    windows: &[String],
    size: (f64, f64),
) -> Result<Webview, String> {
    let (window, rect) = find_place(app, windows, size)?;
    println!("[web-page] opens under the page of {}", window.label());
    #[cfg(target_os = "linux")]
    {
        tauri::async_runtime::block_on(crate::page_overlay::add_page_under(&window, page, rect))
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

/// Brings a page over the app's page, in the area that page left it.
pub fn uncover(page: &Webview, host: &Webview, area: PageArea) -> Result<(), String> {
    let rect = page_area_in_window(host, area)?;
    #[cfg(target_os = "linux")]
    {
        crate::page_overlay::place_page(page, rect).map_err(|e| e.to_string())?;
    }
    #[cfg(not(target_os = "linux"))]
    {
        page.set_position(rect.position())
            .and_then(|()| page.set_size(rect.size()))
            .map_err(|e| e.to_string())?;
    }
    system::uncover(page).map_err(|e| e.to_string())
}

/// Moves a page, as it is, under the app's page of another window.
fn move_to(page: &Webview, window: &Window, rect: LogicalRect) -> tauri::Result<()> {
    page.reparent(window)?;
    #[cfg(target_os = "linux")]
    crate::page_overlay::place_page(page, rect)?;
    system::cover(page)?;
    #[cfg(not(target_os = "linux"))]
    {
        page.set_position(rect.position())?;
        page.set_size(rect.size())?;
    }
    Ok(())
}

/// A projector window closes: its pages go on under the main window's page,
/// for the preview, the other screens, and the window opened again.
pub fn keep_pages_of_closing_window(window: &Window) {
    let app = window.app_handle();
    let Some(main) = app.get_window(MAIN_WINDOW_LABEL) else {
        return;
    };
    for page in app.state::<WebPages>().for_window(window.label()) {
        let Some(webview) = app.get_webview(&label(&page)) else {
            continue;
        };
        if webview.window().label() != window.label() {
            continue;
        }
        let Ok(size) = host_rect(&webview) else {
            continue;
        };
        let rect = LogicalRect {
            x: 0.0,
            y: 0.0,
            ..size
        };
        if let Err(e) = move_to(&webview, &main, rect) {
            println!("[web-page] {page} could not leave its window: {e}");
        }
    }
}

/// A projector window opened: the pages that wait for one go under its page.
pub fn gather_in_new_window(host: &Webview) {
    let app = host.app_handle();
    let Ok(rect) = host_rect(host) else { return };
    for page in app.state::<WebPages>().for_window(host.label()) {
        let Some(webview) = app.get_webview(&label(&page)) else {
            continue;
        };
        if webview.window().label() != MAIN_WINDOW_LABEL {
            continue;
        }
        if let Err(e) = move_to(&webview, &host.window(), rect) {
            println!("[web-page] {page} could not go to {}: {e}", host.label());
        }
    }
}
