//! Linux: in-app pages lie over the app's page, where it left room for them.
//! Tauri packs every webview of a window into its vertical GTK box, which would
//! share the window's height between them and ignore their position. So the box
//! holds one overlay: the app's page fills it, and the others are placed on it,
//! or under it (a web page the screens don't show yet). GTK's overlay keeps its
//! first child below the rest, so that is an empty one.
//! Open this when an embedded page sits in the wrong place on Linux.

use gtk::glib;
use gtk::prelude::*;

use crate::page_area::LogicalRect;

/// Puts the app's page in an overlay. Called while its window is still hidden:
/// moving a page that is on screen makes it flash.
pub fn hold_app_page<R: tauri::Runtime>(window: &tauri::WebviewWindow<R>) -> tauri::Result<()> {
    window.with_webview(|webview| {
        let page = webview.inner().upcast::<gtk::Widget>();
        let window_box = page.parent().and_then(|p| p.downcast::<gtk::Box>().ok());
        let Some(window_box) = window_box else {
            return eprintln!("[webview] the app's page is not in its window's box");
        };
        let overlay = gtk::Overlay::new();
        // A placed page (lay_over) gets its own size, not the one it would like:
        // moved from a larger window it would keep that one's. GTK adds its margins.
        overlay.connect_get_child_position(|_, page| {
            let (width, height) = page.size_request();
            (width > 0 && height > 0).then(|| gtk::Rectangle::new(0, 0, width, height))
        });
        window_box.remove(&page);
        overlay.add(&gtk::DrawingArea::new());
        overlay.add_overlay(&page);
        window_box.pack_start(&overlay, true, true, 0);
        overlay.show_all();
    })
}

/// Adds an in-app page to the window, at `rect`. All of it in one turn of the
/// main loop, so the box is never drawn with two pages in it.
pub async fn add_page(
    window: &tauri::Window,
    page: tauri::webview::WebviewBuilder<tauri::Wry>,
    rect: LogicalRect,
) -> Result<(), String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    let target = window.clone();
    window
        .run_on_main_thread(move || {
            let added = target
                .add_child(page, rect.position(), rect.size())
                .and_then(|page| place_page(&page, rect));
            let _ = tx.send(added);
        })
        .map_err(|e| e.to_string())?;
    rx.await
        .map_err(|e| e.to_string())?
        .map_err(|e| format!("Failed to create child webview: {e}"))
}

/// Adds a page under the app's page, at `rect`, in one turn of the main loop:
/// it is never seen above it.
pub async fn add_page_under(
    window: &tauri::Window,
    page: tauri::webview::WebviewBuilder<tauri::Wry>,
    rect: LogicalRect,
) -> Result<tauri::Webview, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    let target = window.clone();
    window
        .run_on_main_thread(move || {
            let added = target
                .add_child(page, rect.position(), rect.size())
                .and_then(|page| {
                    page.with_webview(move |webview| {
                        let widget = webview.inner().upcast();
                        draw_only_above(&widget);
                        lay_over(&widget, rect);
                        lower(&widget);
                    })?;
                    Ok(page)
                });
            let _ = tx.send(added);
        })
        .map_err(|e| e.to_string())?;
    rx.await
        .map_err(|e| e.to_string())?
        .map_err(|e| format!("Failed to add the web page: {e}"))
}

/// Puts a page under every other one of its window.
pub fn lower(page: &gtk::Widget) {
    reorder(page, 0);
}

/// Puts a page over every other one of its window.
pub fn raise(page: &gtk::Widget) {
    reorder(page, -1);
}

fn reorder(page: &gtk::Widget, index: i32) {
    match page
        .parent()
        .and_then(|p| p.downcast::<gtk::Overlay>().ok())
    {
        Some(overlay) => {
            overlay.reorder_overlay(page, index);
            draw_whole_window(page);
        }
        None => eprintln!("[webview] the page is on no overlay"),
    }
}

/// Draws all of the page's window in its next frames. After a change of order GTK
/// draws only the part that changed, and through OpenGL it counts that part from
/// the window's bottom (GTK 3.24): a strip of the page put under would stay.
fn draw_whole_window(page: &gtk::Widget) {
    const FRAMES: u32 = 5;
    let Some(window) = page.toplevel() else {
        return;
    };
    window.queue_draw();
    let drawn = std::cell::Cell::new(0);
    window.add_tick_callback(move |window, _| {
        window.queue_draw();
        drawn.set(drawn.get() + 1);
        if drawn.get() < FRAMES {
            glib::ControlFlow::Continue
        } else {
            glib::ControlFlow::Break
        }
    });
}

/// A page under the app's draws nothing, and goes on: with two pages drawn in one
/// window through OpenGL, GTK leaves a strip of the lower one on the screen. It
/// is still asked to draw, or its web process would wait for that.
fn draw_only_above(page: &gtk::Widget) {
    page.connect_draw(|page, picture| {
        if lies_under_app_page(page) {
            picture.rectangle(0.0, 0.0, 0.0, 0.0);
            picture.clip();
        }
        glib::Propagation::Proceed
    });
}

/// The app's page is the one with no size of its own (lay_over).
fn lies_under_app_page(page: &gtk::Widget) -> bool {
    let overlay = page
        .parent()
        .and_then(|p| p.downcast::<gtk::Overlay>().ok());
    overlay.is_some_and(|overlay| {
        let above = overlay
            .children()
            .into_iter()
            .skip_while(|child| child != page);
        above.skip(1).any(|child| child.size_request() == (-1, -1))
    })
}

/// Places an in-app page over the app's page.
pub fn place_page(page: &tauri::Webview, rect: LogicalRect) -> tauri::Result<()> {
    page.with_webview(move |webview| lay_over(&webview.inner().upcast(), rect))
}

/// Shows a hidden in-app page at `rect`. Shown first and placed second: a page
/// placed while it is hidden keeps the picture of its old size.
pub fn show_page(page: &tauri::Webview, rect: LogicalRect) -> tauri::Result<()> {
    page.with_webview(move |webview| {
        let page: gtk::Widget = webview.inner().upcast();
        page.show();
        lay_over(&page, rect);
    })
}

/// GTK's pixels are the window's logical ones.
fn lay_over(page: &gtk::Widget, rect: LogicalRect) {
    if !lies_on_overlay(page) {
        return eprintln!("[webview] no overlay to place the page on");
    }
    page.set_halign(gtk::Align::Start);
    page.set_valign(gtk::Align::Start);
    page.set_margin_start(rect.x.round() as i32);
    page.set_margin_top(rect.y.round() as i32);
    page.set_size_request(rect.width.round() as i32, rect.height.round() as i32);
}

/// Moves a page Tauri has just packed into the window's box onto the overlay
/// there. False when there is none.
fn lies_on_overlay(page: &gtk::Widget) -> bool {
    let Some(parent) = page.parent() else {
        return false;
    };
    let Ok(window_box) = parent.downcast::<gtk::Box>() else {
        return true;
    };
    let overlay = window_box
        .children()
        .into_iter()
        .find_map(|child| child.downcast::<gtk::Overlay>().ok());
    let Some(overlay) = overlay else {
        return false;
    };
    window_box.remove(page);
    overlay.add_overlay(page);
    true
}
