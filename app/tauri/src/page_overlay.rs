//! Linux: in-app pages lie over the app's page, where it left room for them.
//! Tauri packs every webview of a window into its vertical GTK box, which would
//! share the window's height between them and ignore their position. So the box
//! holds one overlay: the app's page fills it, and the others are placed on it,
//! or under it (a web page the screens don't show yet). GTK's overlay keeps its
//! first child below the rest, so that is an empty one.
//! Open this when an embedded page sits in the wrong place on Linux.

use gtk::gdk::ffi as gdk_ffi;
use gtk::glib::translate::ToGlibPtr;
use gtk::{cairo::ffi as cairo_ffi, gdk, glib, prelude::*};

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
        overlay.connect_realize(|overlay| {
            if let Some(window) = overlay.window() {
                draw_all_of(&window.toplevel());
            }
        });
        // Until its first picture the app's page draws nothing: a web page under it
        // would be seen in a projector window that opens.
        page.connect_draw(|page, picture| {
            if lies_over_a_page(page) {
                picture.set_source_rgb(0.0, 0.0, 0.0);
                let _ = picture.paint();
            }
            glib::Propagation::Proceed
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
    // GTK puts the pages' places in this order at the next layout: until then the
    // operator's own click would go to this page.
    if let Some(place) = page.parent_window() {
        place.lower();
    }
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
            page.queue_draw();
        }
        None => eprintln!("[webview] the page is on no overlay"),
    }
}

/// Whether more than the overlay's empty first child lies under the app's page.
fn lies_over_a_page(app_page: &gtk::Widget) -> bool {
    let overlay = app_page
        .parent()
        .and_then(|p| p.downcast::<gtk::Overlay>().ok());
    overlay.is_some_and(|overlay| overlay.children().get(1) != Some(app_page))
}

/// Every redraw of the window draws all of it. Without a graphics card WebKitGTK
/// (2.52, AcceleratedBackingStore::Buffer::paint) draws a part of a page counted
/// from the page's bottom: where a page under the app's drew, a strip of it would
/// be seen, the app's page being drawn over another part.
fn draw_all_of(window: &gdk::Window) {
    unsafe extern "C" fn widen(
        window: *mut gdk_ffi::GdkWindow,
        part: *mut cairo_ffi::cairo_region_t,
    ) {
        let mut whole = cairo_ffi::cairo_rectangle_int_t {
            x: 0,
            y: 0,
            width: gdk_ffi::gdk_window_get_width(window),
            height: gdk_ffi::gdk_window_get_height(window),
        };
        cairo_ffi::cairo_region_union_rectangle(part, &mut whole);
    }
    // SAFETY: GDK calls it with its own window and region, on the main thread.
    unsafe { gdk_ffi::gdk_window_set_invalidate_handler(window.to_glib_none().0, Some(widen)) };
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
    // GTK shows the page's place at the next layout: until then a click or a key
    // sent to the page would be lost.
    if let Some(place) = page.parent_window() {
        place.show();
    }
    true
}
