//! Where a web page lies: in the main screen's projector window, under the
//! app's own page there until the screens show it, so it is loaded and running
//! by then. Hidden it would stop. With no projector window open it lies under
//! the main window's page, at the main screen's size.

use super::section::View;
use super::{label, layers, WebPages};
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

/// Adds a page under the app's page of its window.
pub fn add_covered(
    app: &AppHandle,
    page: WebviewBuilder<tauri::Wry>,
    windows: &[String],
    size: (f64, f64),
) -> Result<(Webview, LogicalRect), String> {
    let (window, rect) = find_place(app, windows, size)?;
    println!("[web-page] opens under the page of {}", window.label());
    Ok((layers::add_covered(&window, page, rect)?, rect))
}

/// Whether a page is still to be shown as `view` says.
fn is_still(app: &AppHandle, page: &str, view: View) -> impl Fn() -> bool + Send + 'static {
    let (app, page) = (app.clone(), page.to_owned());
    move || app.state::<WebPages>().view(&page) == Some(view)
}

/// Brings `page` over the app's page, in the area that page left it.
pub fn uncover(
    webview: &Webview,
    page: &str,
    host: &Webview,
    area: PageArea,
) -> Result<(), String> {
    let place = page_area_in_window(host, area)?;
    let app = host.app_handle();
    let changed = app
        .state::<WebPages>()
        .change_view(page, |view| view.place = place);
    let (before, now) = changed.ok_or("the page is closed")?;
    layers::uncover(webview, &before, &now, is_still(app, page, now))
}

/// Shows a page another way (its zoom, its section), where it lies.
pub fn change(webview: &Webview, page: &str, how: impl FnOnce(&mut View)) -> Result<(), String> {
    let app = webview.app_handle();
    let changed = app.state::<WebPages>().change_view(page, how);
    let (before, now) = changed.ok_or("the page is closed")?;
    layers::change(webview, &before, &now, is_still(app, page, now)).map_err(|e| e.to_string())
}

/// Moves `page` under the app's page of another window.
fn move_to(webview: &Webview, page: &str, window: &Window, place: LogicalRect) {
    let app = webview.app_handle();
    let changed = app
        .state::<WebPages>()
        .change_view(page, |view| view.place = place);
    let Some((_, now)) = changed else { return };
    if let Err(e) = layers::move_covered(webview, window, &now, is_still(app, page, now)) {
        println!("[web-page] {page} could not go to {}: {e}", window.label());
    }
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
        let Some(view) = app.state::<WebPages>().view(&page) else {
            continue;
        };
        let place = LogicalRect {
            x: 0.0,
            y: 0.0,
            ..view.place
        };
        move_to(&webview, &page, &main, place);
    }
}

/// A page was just made: a projector window may have opened meanwhile.
pub fn join_projector(app: &AppHandle, windows: &[String]) {
    if let Some(host) = windows.iter().find_map(|label| app.get_webview(label)) {
        let _ = app.run_on_main_thread(move || gather_in_new_window(&host));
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
        move_to(&webview, &page, &host.window(), rect);
    }
}
