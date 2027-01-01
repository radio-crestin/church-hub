//! Linux: in-app pages lie over the app's page, where it left room for them.
//! Tauri puts every webview of a window on one GtkFixed in its vertical GTK box,
//! in the order they came, at whole sizes of its own. So the box holds an overlay
//! in its place: the app's page fills it, and the others are placed on it, or
//! under it (a web page the screens don't show yet). GTK's overlay keeps its first
//! child below the rest, so that is an empty one.
//! Open this when an embedded page sits in the wrong place on Linux.

use gtk::gdk::ffi as gdk_ffi;
use gtk::glib::translate::ToGlibPtr;
use gtk::{cairo, cairo::ffi as cairo_ffi, gdk, glib, prelude::*};

use crate::page_area::LogicalRect;

/// What a page's widget keeps of how it lies.
const PLACE: &str = "church-hub-place";
const SEEN: &str = "church-hub-seen";

/// Puts the app's page in an overlay. Called while its window is still hidden:
/// moving a page that is on screen makes it flash.
pub fn hold_app_page<R: tauri::Runtime>(window: &tauri::WebviewWindow<R>) -> tauri::Result<()> {
    window.with_webview(|webview| {
        let page = webview.inner().upcast::<gtk::Widget>();
        let (Some(tauris), Some(window_box)) = (container_of(&page), window_box_of(&page)) else {
            return eprintln!("[webview] the app's page is not in its window's box");
        };
        let overlay = gtk::Overlay::new();
        // A placed page (lay_over) gets its own place and size, not the ones it
        // would like: moved from a larger window it would keep that one's.
        overlay.connect_get_child_position(|_, page| place_of(page));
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
        take_from(&tauris, &page);
        // Tauri still adds each new page to it (lies_on_overlay takes it from there),
        // but it has no room of its own, also not once the window shows all it has.
        tauris.set_no_show_all(true);
        tauris.hide();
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
    let place = gtk::Rectangle::new(
        rect.x.round() as i32,
        rect.y.round() as i32,
        rect.width.round() as i32,
        rect.height.round() as i32,
    );
    // SAFETY: read with the same type (place_of), and gone with the page.
    unsafe { page.set_data(PLACE, place) };
    page.queue_resize();
}

/// Places a page without waiting for GTK's next layout.
pub fn place_now(page: &gtk::Widget, rect: LogicalRect) {
    lay_over(page, rect);
    if let Some(overlay) = page.parent() {
        overlay.preferred_size();
        overlay.size_allocate(&overlay.allocation());
    }
}

/// Where a page was placed on its overlay: also partly outside it, as no margin
/// of GTK's could say.
fn place_of(page: &gtk::Widget) -> Option<gtk::Rectangle> {
    // SAFETY: only lay_over writes it, with this type.
    unsafe {
        page.data::<gtk::Rectangle>(PLACE)
            .map(|place| *place.as_ref())
    }
}

/// Only `seen` of a page is seen, from its own corner; None: all of it.
pub fn draw_part(page: &gtk::Widget, seen: Option<LogicalRect>) {
    // SAFETY: written and read here alone, with one type.
    unsafe {
        if page.data::<Option<LogicalRect>>(SEEN).is_none() {
            page.connect_draw(|page, picture| {
                let seen = page.data::<Option<LogicalRect>>(SEEN);
                match seen.and_then(|seen| *seen.as_ref()) {
                    Some(seen) => draw_only(page, picture, seen),
                    None => glib::Propagation::Proceed,
                }
            });
        }
        page.set_data(SEEN, seen);
    }
    page.queue_draw();
}

/// Draws `seen` of a page, and black over the rest. The page always draws all of
/// itself, apart: WebKit goes on only once its last picture was drawn, and
/// without a graphics card it draws a part of one counted from its bottom.
fn draw_only(page: &gtk::Widget, picture: &cairo::Context, seen: LogicalRect) -> glib::Propagation {
    let all = cairo::Rectangle::new(
        0.0,
        0.0,
        f64::from(page.allocated_width()),
        f64::from(page.allocated_height()),
    );
    let drawn = cairo::RecordingSurface::create(cairo::Content::ColorAlpha, Some(all))
        .and_then(|surface| Ok((cairo::Context::new(&surface)?, surface)))
        .and_then(|(whole, surface)| {
            let widget: *mut gtk::ffi::GtkWidget = page.to_glib_none().0;
            // SAFETY: what GTK itself calls to have a widget drawn.
            unsafe {
                let class = (*widget.cast::<glib::gobject_ffi::GTypeInstance>()).g_class;
                if let Some(draw) = (*class.cast::<gtk::ffi::GtkWidgetClass>()).draw {
                    draw(widget, whole.to_raw_none());
                }
            }
            picture.set_source_rgb(0.0, 0.0, 0.0);
            picture.paint()?;
            // Inwards: not a line of what is beside it.
            let (left, top) = (seen.x.ceil(), seen.y.ceil());
            let (right, bottom) = (
                (seen.x + seen.width).floor(),
                (seen.y + seen.height).floor(),
            );
            picture.rectangle(left, top, right - left, bottom - top);
            picture.set_source_surface(&surface, 0.0, 0.0)?;
            picture.fill()
        });
    if let Err(e) = drawn {
        eprintln!("[webview] a page's section is not drawn: {e}");
    }
    glib::Propagation::Stop
}

/// What holds a page directly: Tauri's GtkFixed, or the overlay.
fn container_of(page: &gtk::Widget) -> Option<gtk::Container> {
    page.parent()?.downcast().ok()
}

/// Takes a page off Tauri's GtkFixed, and the size it was given there as its
/// least: larger than its window, a page no longer draws what changes.
fn take_from(tauris: &gtk::Container, page: &gtk::Widget) {
    tauris.remove(page);
    page.set_size_request(-1, -1);
}

fn window_box_of(page: &gtk::Widget) -> Option<gtk::Box> {
    page.ancestor(gtk::Box::static_type())?.downcast().ok()
}

/// Moves a page Tauri has just added to the window onto the overlay there. False
/// when there is none.
fn lies_on_overlay(page: &gtk::Widget) -> bool {
    let Some(container) = container_of(page) else {
        return false;
    };
    if container.is::<gtk::Overlay>() {
        return true;
    }
    let overlay = window_box_of(page).and_then(|window_box| {
        let mut children = window_box.children().into_iter();
        children.find_map(|child| child.downcast::<gtk::Overlay>().ok())
    });
    let Some(overlay) = overlay else {
        return false;
    };
    take_from(&container, page);
    overlay.add_overlay(page);
    // GTK shows the page's place at the next layout: until then a click or a key
    // sent to the page would be lost.
    if let Some(place) = page.parent_window() {
        place.show();
    }
    true
}
