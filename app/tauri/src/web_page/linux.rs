//! Linux (WebKitGTK): what a web page on the screens needs of its web view.

use super::messages::{Input, Key, Trouble};
use super::page_proxy::PageProxy;
use super::picture::Taken;
use crate::page_area::LogicalRect;
use crate::screen_capture::frame::{PixelFormat, Pixels};
use gdk::ffi as gdk_ffi;
use gtk::cairo::ImageSurface;
use gtk::glib::translate::ToGlibPtr;
use gtk::{gdk, gio, glib, prelude::*};
use std::cell::RefCell;
use tauri::webview::WebviewBuilder;
use tauri::{AppHandle, Webview, Wry};
use webkit2gtk::{
    AuthenticationRequestExt, ColorChooserRequestExt, FileChooserRequestExt, NetworkError,
    PolicyError, SnapshotOptions, SnapshotRegion, WebViewExt,
};

/// All that the page loads goes through `proxy` (page_proxy.rs).
pub fn through_proxy(
    _: &AppHandle,
    page: WebviewBuilder<Wry>,
    proxy: PageProxy,
    _: &[String],
) -> Result<WebviewBuilder<Wry>, String> {
    let address = proxy.address().parse();
    Ok(page.proxy_url(address.map_err(|e| format!("no proxy: {e}"))?))
}

pub fn cover(page: &Webview) -> tauri::Result<()> {
    page.with_webview(|page| crate::page_overlay::lower(&page.inner().upcast()))
}

pub fn uncover(page: &Webview) -> tauri::Result<()> {
    page.with_webview(|page| crate::page_overlay::raise(&page.inner().upcast()))
}

/// Lays the page at `rect` and at `zoom`: its zoom first, for WebKit draws a page
/// at once for its new size, and a site would see a width it never has.
pub fn put_zoomed(page: &Webview, rect: LogicalRect, zoom: f64) -> tauri::Result<()> {
    page.eval(KEEP_SCROLLED)?;
    page.with_webview(move |page| {
        let page = page.inner();
        page.set_zoom_level(zoom);
        crate::page_overlay::place_now(page.upcast_ref(), rect);
    })
}

/// Less zoom in a large view can leave a page too short to stay scrolled as far
/// down as it was: it goes back there, by the first of several changes in a row.
const KEEP_SCROLLED: &str = "(() => {
    const key = Symbol.for('church-hub-scrolled')
    const at = { left: scrollX, top: scrollY, behavior: 'instant' }
    const kept = (window[key] ??= { goBack: () => scrollTo(at) })
    addEventListener('resize', kept.goBack)
    clearTimeout(kept.timer)
    kept.timer = setTimeout(() => {
        removeEventListener('resize', kept.goBack)
        delete window[key]
    }, 1000)
})()";

/// Only `seen` of the page is drawn, from its own corner; None: all of it.
pub fn show_part(page: &Webview, seen: Option<LogicalRect>) -> tauri::Result<()> {
    page.with_webview(move |page| crate::page_overlay::draw_part(&page.inner().upcast(), seen))
}

pub fn set_sound(page: &Webview, on: bool) -> tauri::Result<()> {
    page.with_webview(move |page| page.inner().set_is_muted(!on))
}

/// Silent until the screens show it, with no window or menu of its own. It says
/// what went `wrong`.
pub fn harden(page: &Webview, wrong: impl Fn(Trouble) + Send + 'static) -> tauri::Result<()> {
    page.with_webview(move |page| {
        let page = page.inner();
        end_unused_keys(page.upcast_ref());
        page.set_is_muted(true);
        // A video's full screen is the page's own area, never its window's:
        // that may be the operator's.
        page.connect_enter_fullscreen(|_| true);
        page.connect_leave_fullscreen(|_| true);
        page.connect_show_option_menu(|_, _, _, _| true);
        page.connect_run_color_chooser(|_, asked| {
            asked.cancel();
            true
        });
        page.connect_run_file_chooser(|_, asked| {
            asked.cancel();
            true
        });
        page.connect_authenticate(|_, asked| {
            asked.cancel();
            true
        });
        let wrong = std::rc::Rc::new(wrong);
        let ended = wrong.clone();
        page.connect_web_process_terminated(move |_, _| ended(Trouble::Gone));
        // True: the page stays as it was, instead of WebKit's own error page.
        page.connect_load_failed(move |_, _, _, error| {
            let was_stopped = error.matches(NetworkError::Cancelled)
                || error.matches(PolicyError::FrameLoadInterruptedByPolicyChange);
            if !was_stopped {
                wrong(Trouble::NotLoaded);
            }
            true
        });
    })
}

pub fn can_go_back(page: &Webview, tell: impl FnOnce(bool) + Send + 'static) -> tauri::Result<()> {
    page.with_webview(move |page| tell(page.inner().can_go_back()))
}

/// The whole page's picture, at its own size: the stream fits it to its viewers.
pub fn take_picture(
    page: &Webview,
    _width: u32,
    _anew: bool,
    take: impl FnOnce(Option<Taken>) + Send + 'static,
) -> tauri::Result<()> {
    page.with_webview(move |page| {
        page.inner().snapshot(
            SnapshotRegion::Visible,
            SnapshotOptions::empty(),
            gio::Cancellable::NONE,
            move |taken| take(taken.ok().and_then(to_picture)),
        );
    })
}

fn to_picture(surface: gtk::cairo::Surface) -> Option<Taken> {
    let mut image = ImageSurface::try_from(surface).ok()?;
    image.flush();
    let (width, height) = (image.width() as u32, image.height() as u32);
    let stride = image.stride() as usize;
    // Cairo's ARGB32 is BGRA in memory on every computer the app runs on.
    let data = image.data().ok()?.to_vec();
    Some(Taken {
        width,
        height,
        pixels: Pixels::Cpu {
            data,
            stride,
            format: PixelFormat::Bgra,
        },
    })
}

pub fn send_input(page: &Webview, input: Input) -> tauri::Result<()> {
    page.with_webview(move |page| {
        let page: gtk::Widget = page.inner().upcast();
        let holder = focus_holder(&page);
        do_input(&page, input);
        // WebKitGTK takes its window's keyboard on a click. In the main window
        // that is the operator's, who goes on typing in the app.
        if let Some(holder) = holder.filter(|holder| *holder != page) {
            holder.grab_focus();
        }
    })
}

/// The widget that has the keyboard in the page's window.
fn focus_holder(page: &gtk::Widget) -> Option<gtk::Widget> {
    page.toplevel()?
        .downcast::<gtk::Window>()
        .ok()?
        .focused_widget()
}

fn do_input(page: &gtk::Widget, input: Input) {
    match input {
        Input::Move { x, y } => pointer(page, x, y, Pointer::Move),
        Input::Down { x, y, .. } => {
            pointer(page, x, y, Pointer::Move);
            pointer(page, x, y, Pointer::Down);
        }
        Input::Up { x, y, .. } => pointer(page, x, y, Pointer::Up),
        Input::Wheel { x, y, dx, dy } => pointer(page, x, y, Pointer::Wheel(dx, dy)),
        Input::Text { text } => {
            for character in text.chars() {
                let key = match character {
                    '\n' => gdk::keys::constants::Return,
                    '\t' => gdk::keys::constants::Tab,
                    other => gdk::keys::Key::from_unicode(other),
                };
                press(page, key, gdk::ModifierType::empty());
            }
        }
        Input::Key {
            key,
            shift,
            command,
        } => {
            let mut state = gdk::ModifierType::empty();
            state.set(gdk::ModifierType::SHIFT_MASK, shift);
            state.set(
                gdk::ModifierType::CONTROL_MASK,
                command || key == Key::SelectAll,
            );
            press(page, key_of(key), state);
        }
    }
}

fn key_of(key: Key) -> gdk::keys::Key {
    use gdk::keys::constants as keys;
    match key {
        Key::Enter => keys::Return,
        Key::Tab => keys::Tab,
        Key::Backspace => keys::BackSpace,
        Key::Delete => keys::Delete,
        Key::ArrowLeft => keys::Left,
        Key::ArrowRight => keys::Right,
        Key::ArrowUp => keys::Up,
        Key::ArrowDown => keys::Down,
        Key::Home => keys::Home,
        Key::End => keys::End,
        Key::PageUp => keys::Page_Up,
        Key::PageDown => keys::Page_Down,
        Key::SelectAll => keys::a,
    }
}

enum Pointer {
    Move,
    Down,
    Up,
    Wheel(f64, f64),
}

/// What WebKitGTK scrolls for one step of a wheel, in the page's pixels.
const WHEEL_STEP: f64 = 40.0;

/// An event's time, as the display server stamps them (WebKitGTK counts double
/// clicks by it).
fn now() -> u32 {
    (glib::monotonic_time() / 1000) as u32
}

/// Hands `page` one event made here: nothing goes through the desktop.
fn hand_over(
    page: &gtk::Widget,
    kind: gdk_ffi::GdkEventType,
    device: Option<gdk::Device>,
    fill: impl FnOnce(*mut gdk_ffi::GdkEvent, *mut gdk_ffi::GdkWindow),
) {
    let (Some(window), Some(device)) = (page.window(), device) else {
        return;
    };
    // SAFETY: a new event of `kind`, freed below; gdk_event_free lets go of its
    // window, so the event gets a reference of its own. `fill` writes only the
    // fields of `kind`.
    unsafe {
        let event = gdk_ffi::gdk_event_new(kind);
        let window: *mut gdk_ffi::GdkWindow = window.to_glib_full();
        fill(event, window);
        gdk_ffi::gdk_event_set_device(event, device.to_glib_none().0);
        gtk::ffi::gtk_widget_event(page.to_glib_none().0, event);
        gdk_ffi::gdk_event_free(event);
    }
}

fn seat() -> Option<gdk::Seat> {
    gdk::Display::default()?.default_seat()
}

fn pointer(page: &gtk::Widget, x: f64, y: f64, what: Pointer) {
    let x = x * f64::from(page.allocated_width());
    let y = y * f64::from(page.allocated_height());
    let device = seat().and_then(|seat| seat.pointer());
    match what {
        Pointer::Move => hand_over(page, gdk_ffi::GDK_MOTION_NOTIFY, device, |event, window| {
            // SAFETY: a motion event's own fields.
            let motion = unsafe { &mut (*event).motion };
            motion.window = window;
            motion.time = now();
            (motion.x, motion.y, motion.x_root, motion.y_root) = (x, y, x, y);
        }),
        Pointer::Down | Pointer::Up => {
            let kind = if matches!(what, Pointer::Down) {
                gdk_ffi::GDK_BUTTON_PRESS
            } else {
                gdk_ffi::GDK_BUTTON_RELEASE
            };
            hand_over(page, kind, device, |event, window| {
                // SAFETY: a button event's own fields.
                let button = unsafe { &mut (*event).button };
                button.window = window;
                button.time = now();
                button.button = 1;
                (button.x, button.y, button.x_root, button.y_root) = (x, y, x, y);
            });
        }
        Pointer::Wheel(dx, dy) => {
            hand_over(page, gdk_ffi::GDK_SCROLL, device, |event, window| {
                // SAFETY: a scroll event's own fields.
                let scroll = unsafe { &mut (*event).scroll };
                scroll.window = window;
                scroll.time = now();
                scroll.direction = gdk_ffi::GDK_SCROLL_SMOOTH;
                (scroll.delta_x, scroll.delta_y) = (dx / WHEEL_STEP, dy / WHEEL_STEP);
                (scroll.x, scroll.y, scroll.x_root, scroll.y_root) = (x, y, x, y);
            });
        }
    }
}

/// WebKitGTK hands a key the page has no use for back to the page's window,
/// which gives it to the app's own page, and takes the next key sent to the page
/// for it: a word's first letter was lost. In every window the page is in, such
/// a key goes back to the page alone, where it ends.
fn end_unused_keys(page: &gtk::Widget) {
    let watched = RefCell::new(None::<(glib::WeakRef<gtk::Widget>, glib::SignalHandlerId)>);
    let watch = move |page: &gtk::Widget| {
        if let Some((window, handler)) = watched.take() {
            if let Some(window) = window.upgrade() {
                window.disconnect(handler);
            }
        }
        let Some(window) = page.toplevel().filter(|it| it.is::<gtk::Window>()) else {
            return;
        };
        let own = page.downgrade();
        let handler = window.connect_key_press_event(move |_, key| match own.upgrade() {
            Some(page) if key.window() == page.window() => {
                page.event(key);
                glib::Propagation::Stop
            }
            _ => glib::Propagation::Proceed,
        });
        watched.replace(Some((window.downgrade(), handler)));
    };
    watch(page);
    page.connect_hierarchy_changed(move |page, _| watch(page));
}

fn press(page: &gtk::Widget, key: gdk::keys::Key, state: gdk::ModifierType) {
    let code = gdk::Display::default()
        .and_then(|display| gdk::Keymap::for_display(&display))
        .and_then(|keymap| keymap.entries_for_keyval(*key).into_iter().next());
    for kind in [gdk_ffi::GDK_KEY_PRESS, gdk_ffi::GDK_KEY_RELEASE] {
        let device = seat().and_then(|seat| seat.keyboard());
        hand_over(page, kind, device, |event, window| {
            // SAFETY: a key event's own fields.
            let pressed = unsafe { &mut (*event).key };
            pressed.window = window;
            pressed.time = now();
            pressed.state = state.bits();
            pressed.keyval = *key;
            if let Some(code) = &code {
                pressed.hardware_keycode = code.keycode() as u16;
                pressed.group = code.group() as u8;
            }
        });
    }
}
