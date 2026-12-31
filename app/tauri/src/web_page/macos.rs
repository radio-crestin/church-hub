//! macOS (WKWebView): what a web page on the screens needs of its web view.
//! Every event is made here and handed to the page's own view: nothing goes
//! through the desktop, nothing needs a permission, and no window comes
//! forward or takes the keyboard.

use super::messages::{Input, Key, Trouble};
use super::page_proxy::PageProxy;
use super::picture::Taken;
use crate::page_area::LogicalRect;
use crate::screen_capture::frame::{PixelFormat, Pixels};
use block2::RcBlock;
use objc2::rc::{Allocated, Retained};
use objc2::runtime::{AnyClass, AnyObject, NSObjectProtocol};
use objc2::{class, msg_send, sel, ClassType, MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{
    NSEvent, NSEventModifierFlags, NSEventType, NSImage, NSScreen, NSWindowOrderingMode,
};
use objc2_core_foundation::{CGPoint, CGRect, CGSize};
use objc2_core_graphics::{
    CGBitmapContextCreate, CGColor, CGColorSpace, CGContext, CGEvent, CGImage, CGImageAlphaInfo,
    CGImageByteOrderInfo, CGScrollEventUnit,
};
use objc2_foundation::{
    NSArray, NSBundle, NSDictionary, NSError, NSNotFound, NSNumber, NSPoint, NSProcessInfo,
    NSRange, NSString, NSUUID,
};
use objc2_web_kit::{
    WKContentRuleList, WKContentRuleListStore, WKSnapshotConfiguration, WKWebView,
    WKWebViewConfiguration, WKWebsiteDataStore,
};
use serde_json::json;
use std::cell::Cell;
use std::ffi::{c_char, CStr, CString};
use std::net::IpAddr;
use std::ptr::null_mut;
use std::sync::mpsc;
use std::time::Duration;
use tauri::webview::WebviewBuilder;
use tauri::{AppHandle, Webview, Wry};

/// The data store the web pages share, apart from the app's own. macOS keeps
/// named stores from version 14; before it the pages keep nothing.
const DATA_STORE: [u8; 16] = *b"church-hub-pages";

/// The page keeps what it keeps in a store of its own, and all it loads goes
/// through `proxy` (page_proxy.rs), but for what is written as this computer:
/// WebKit asks no proxy for that, so its own rules block it. Not Tauri's own way
/// (its `macos-proxy`): an app linked with it doesn't start on macOS 13. Never
/// called on the main thread, which does it.
pub fn through_proxy(
    app: &AppHandle,
    page: WebviewBuilder<Wry>,
    proxy: PageProxy,
    own_hosts: &[String],
) -> Result<WebviewBuilder<Wry>, String> {
    let own_addresses: Vec<IpAddr> = own_hosts.iter().filter_map(|h| h.parse().ok()).collect();
    let port = proxy.port;
    let (sender, done) = mpsc::channel();
    app.run_on_main_thread(move || {
        let failed = sender.clone();
        let page = Cell::new(Some(page));
        let asked = compile_rules(&proxy, &own_addresses, move |rules| {
            let Some(page) = page.take() else { return };
            let how = rules.and_then(|rules| proxied(port, rules));
            let _ = sender.send(how.map(|how| page.with_webview_configuration(how)));
        });
        if let Err(e) = asked {
            let _ = failed.send(Err(e));
        }
    })
    .map_err(|e| e.to_string())?;
    done.recv_timeout(Duration::from_secs(10))
        .map_err(|e| format!("the proxy was not set: {e}"))?
}

/// WebKit's rules against this computer as an address writes it, once WebKit
/// has normalized it: 127.1 is 127.0.0.1 by then. `own_addresses`: the ones it
/// has on its networks.
fn compile_rules(
    proxy: &PageProxy,
    own_addresses: &[IpAddr],
    take: impl Fn(Result<&WKContentRuleList, String>) + 'static,
) -> Result<(), String> {
    const HERE: [&str; 6] = [
        r"localhost\.?",
        r"127\.[0-9]+\.[0-9]+\.[0-9]+",
        r"0\.0\.0\.0",
        r"\[::1?\]",
        r"\[::ffff:7f[0-9a-f]+:[0-9a-f]+\]",
        r"\[::ffff:[0-9a-f][0-9a-f]?:[0-9a-f]+\]",
    ];
    let own = own_addresses.iter().flat_map(|address| match address {
        IpAddr::V4(v4) => {
            let [.., high, low] = v4.to_ipv6_mapped().segments();
            let mapped = format!(r"\[::ffff:{high:x}:{low:x}\]");
            vec![v4.to_string().replace('.', r"\."), mapped]
        }
        IpAddr::V6(v6) => vec![format!(r"\[{v6}\]")],
    });
    let mut rules: Vec<_> = HERE
        .map(String::from)
        .into_iter()
        .chain(own)
        .map(|host| {
            let filter = format!("^[a-z]+://([^/]*@)?{host}[:/]");
            json!({ "trigger": { "url-filter": filter }, "action": { "type": "block" } })
        })
        .collect();
    for except in &proxy.except {
        let filter = format!("^http://{}/", except.to_string().replace('.', r"\."));
        let action = json!({ "type": "ignore-previous-rules" });
        rules.push(json!({ "trigger": { "url-filter": filter }, "action": action }));
    }
    let rules = NSString::from_str(&json!(rules).to_string());
    let name = NSString::from_str("church-hub-pages");
    let main_thread = MainThreadMarker::new().ok_or("not on the main thread")?;
    let done = RcBlock::new(move |rules: *mut WKContentRuleList, error: *mut NSError| {
        // SAFETY: WebKit hands over one of the two, live during the call.
        take(match unsafe { (rules.as_ref(), error.as_ref()) } {
            (Some(rules), _) => Ok(rules),
            (None, why) => Err(format!("WebKit took no rules: {why:?}")),
        });
    });
    // SAFETY: on the main thread, which the block comes back to as well.
    unsafe {
        WKContentRuleListStore::defaultStore(main_thread)
            .ok_or("WebKit keeps no rules")?
            .compileContentRuleListForIdentifier_encodedContentRuleList_completionHandler(
                Some(&name),
                Some(&rules),
                Some(&done),
            );
    }
    Ok(())
}

fn proxied(
    port: u16,
    rules: &WKContentRuleList,
) -> Result<Retained<WKWebViewConfiguration>, String> {
    let main_thread = MainThreadMarker::new().ok_or("not on the main thread")?;
    let store = if objc2::available!(macos = 14.0) {
        named_store(port, main_thread)?
    } else {
        store_of_macos_13(port, main_thread)?
    };
    // SAFETY: on the main thread.
    unsafe {
        let how = WKWebViewConfiguration::new(main_thread);
        how.setWebsiteDataStore(&store);
        how.userContentController().addContentRuleList(rules);
        Ok(how)
    }
}

/// macOS 14 and later. Pages open together share one store: the first sets it.
fn named_store(
    port: u16,
    main_thread: MainThreadMarker,
) -> Result<Retained<WKWebsiteDataStore>, String> {
    let id = NSUUID::from_bytes(DATA_STORE);
    // SAFETY: on the main thread; this macOS has all three.
    unsafe {
        let store = WKWebsiteDataStore::dataStoreForIdentifier(&id, main_thread);
        let proxies: Option<Retained<NSArray>> = msg_send![&store, proxyConfigurations];
        if proxies.is_none_or(|proxies| proxies.count() == 0) {
            let proxies = NSArray::from_retained_slice(&[socks_proxy(port)?]);
            let _: () = msg_send![&store, setProxyConfigurations: &*proxies];
        }
        Ok(store)
    }
}

/// On macOS 13 only methods WebKit does not publish give a store a proxy. It
/// gets no other ones any more; without them no page opens.
fn store_of_macos_13(
    port: u16,
    main_thread: MainThreadMarker,
) -> Result<Retained<WKWebsiteDataStore>, String> {
    let on = NSNumber::new_i32(1);
    let host = NSString::from_str("127.0.0.1");
    let port = NSNumber::new_u16(port);
    let proxy = NSDictionary::<NSString, AnyObject>::from_slices(
        &[
            &*NSString::from_str("SOCKSEnable"),
            &*NSString::from_str("SOCKSProxy"),
            &*NSString::from_str("SOCKSPort"),
        ],
        &[&on, &host, &port],
    );
    let kind = AnyClass::get(c"_WKWebsiteDataStoreConfiguration")
        .filter(|kind| {
            kind.instance_method(sel!(initNonPersistentConfiguration))
                .is_some()
                && kind.instance_method(sel!(setProxyConfiguration:)).is_some()
                && WKWebsiteDataStore::class()
                    .instance_method(sel!(_initWithConfiguration:))
                    .is_some()
        })
        .ok_or("this macOS gives web pages no proxy")?;
    // SAFETY: on the main thread; the methods are there, and take these.
    unsafe {
        let how: Allocated<AnyObject> = msg_send![kind, alloc];
        let how: Retained<AnyObject> = msg_send![how, initNonPersistentConfiguration];
        let _: () = msg_send![&how, setProxyConfiguration: &*proxy];
        let store = WKWebsiteDataStore::alloc(main_thread);
        Ok(msg_send![store, _initWithConfiguration: &*how])
    }
}

/// The nw_proxy_config_t of the SOCKS5 proxy at `port` of this computer. Looked
/// up as the app runs: macOS 13 has no such function to link with.
fn socks_proxy(port: u16) -> Result<Retained<AnyObject>, String> {
    type CreateHost = unsafe extern "C" fn(*const c_char, *const c_char) -> *mut AnyObject;
    type CreateSocks = unsafe extern "C" fn(*mut AnyObject) -> *mut AnyObject;
    const NETWORK: &CStr = c"/System/Library/Frameworks/Network.framework/Network";

    let port = CString::new(port.to_string()).map_err(|e| e.to_string())?;
    // SAFETY: Network.framework's own functions, with the types its headers
    // give them; both answers are the caller's to release, or null.
    unsafe {
        let network = libc::dlopen(NETWORK.as_ptr(), libc::RTLD_LAZY);
        let find = |name: &CStr| {
            let function = libc::dlsym(network, name.as_ptr());
            (!function.is_null())
                .then_some(function)
                .ok_or_else(|| format!("this macOS has no {name:?}"))
        };
        let create_host = find(c"nw_endpoint_create_host")?;
        let create_host = std::mem::transmute::<*mut libc::c_void, CreateHost>(create_host);
        let create_socks = find(c"nw_proxy_config_create_socksv5")?;
        let create_socks = std::mem::transmute::<*mut libc::c_void, CreateSocks>(create_socks);
        let host = Retained::from_raw(create_host(c"127.0.0.1".as_ptr(), port.as_ptr()))
            .ok_or("no address of the proxy")?;
        Retained::from_raw(create_socks(Retained::as_ptr(&host).cast_mut()))
            .ok_or_else(|| "no proxy".into())
    }
}

/// Runs `act` with the page's view, on the main thread.
fn with_view(page: &Webview, act: impl FnOnce(&WKWebView) + Send + 'static) -> tauri::Result<()> {
    page.with_webview(move |page| {
        // SAFETY: Tauri hands over its live WKWebView, on the main thread.
        act(unsafe { &*page.inner().cast::<WKWebView>() })
    })
}

fn order(view: &WKWebView, place: NSWindowOrderingMode) {
    // SAFETY: on the main thread (with_view); the view stays in its window, so
    // the page goes on as it was.
    unsafe {
        if let Some(parent) = view.superview() {
            parent.addSubview_positioned_relativeTo(view, place, None);
        }
    }
}

pub fn cover(page: &Webview) -> tauri::Result<()> {
    with_view(page, |view| order(view, NSWindowOrderingMode::Below))
}

pub fn uncover(page: &Webview) -> tauri::Result<()> {
    with_view(page, |view| order(view, NSWindowOrderingMode::Above))
}

/// What Safari, the browser of this view's engine, says it is on this Mac.
pub fn safari_name() -> Option<String> {
    let safari = NSBundle::bundleWithPath(&NSString::from_str("/Applications/Safari.app"))?;
    let key = NSString::from_str("CFBundleShortVersionString");
    let version = safari.objectForInfoDictionaryKey(&key)?;
    let version = version.downcast::<NSString>().ok()?;
    Some(format!(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/{version} Safari/605.1.15"
    ))
}

/// Lays the page at `rect` and at `zoom`, one right after the other. First what
/// makes it longer, or it would forget how far down it was scrolled.
pub fn put_zoomed(page: &Webview, rect: LogicalRect, zoom: f64) -> tauri::Result<()> {
    with_view(page, move |view| {
        // SAFETY: on the main thread (with_view), with a live view.
        unsafe {
            let Some(parent) = view.superview() else {
                return;
            };
            let y = if parent.isFlipped() {
                rect.y
            } else {
                parent.frame().size.height - rect.y - rect.height
            };
            let is_larger = zoom > view.pageZoom();
            if is_larger {
                view.setPageZoom(zoom);
            }
            view.setFrame(CGRect::new(
                CGPoint::new(rect.x, y),
                CGSize::new(rect.width, rect.height),
            ));
            if !is_larger {
                view.setPageZoom(zoom);
            }
        }
    })
}

/// Only `seen` of the page is drawn, from its top left corner; None: all of it.
pub fn show_part(page: &Webview, seen: Option<LogicalRect>) -> tauri::Result<()> {
    with_view(page, move |view| {
        let seen = seen.map(|seen| {
            let y = if view.isFlipped() {
                seen.y
            } else {
                view.bounds().size.height - seen.y - seen.height
            };
            CGRect::new(
                CGPoint::new(seen.x, y),
                CGSize::new(seen.width, seen.height),
            )
        });
        view.setWantsLayer(true);
        // SAFETY: on the main thread; a layer of its own cuts the view's, as
        // Core Animation has it, without its fade.
        unsafe {
            let layer: Option<Retained<AnyObject>> = msg_send![view, layer];
            let Some(layer) = layer else { return };
            let mask: Option<Retained<AnyObject>> = seen.map(|seen| {
                let mask: Retained<AnyObject> = msg_send![class!(CALayer), layer];
                let black = CGColor::new_generic_gray(0.0, 1.0);
                let _: () = msg_send![&*mask, setBackgroundColor: &*black];
                let _: () = msg_send![&*mask, setFrame: view.convertRectToLayer(seen)];
                mask
            });
            let _: () = msg_send![class!(CATransaction), begin];
            let _: () = msg_send![class!(CATransaction), setDisableActions: true];
            let _: () = msg_send![&*layer, setMask: mask.as_deref()];
            let _: () = msg_send![class!(CATransaction), commit];
        }
    })
}

pub fn set_sound(page: &Webview, on: bool) -> tauri::Result<()> {
    with_view(page, move |view| mute(view, !on))
}

/// WebKit mutes a page only for the app that holds it, by a method it does not
/// publish; where a macOS has none, the page's media are muted from inside.
fn mute(view: &WKWebView, muted: bool) {
    const MUTE_AUDIO: usize = 1;
    let state = if muted { MUTE_AUDIO } else { 0 };
    if view.respondsToSelector(sel!(_setPageMuted:)) {
        // SAFETY: the selector is there, and takes the _WKMediaMutedState bits.
        unsafe { msg_send![view, _setPageMuted: state] }
    }
}

/// Silent until the screens show it. What goes `wrong` is not said here: WebKit
/// stays on a page by itself when the next one doesn't load, and tells the app
/// alone that a page's process ended (open_page::process_ended).
pub fn harden(page: &Webview, wrong: impl Fn(Trouble) + Send + 'static) -> tauri::Result<()> {
    drop(wrong);
    with_view(page, |view| {
        mute(view, true);
        // SAFETY: a live view on the main thread; the key is WKPreferences' own.
        unsafe {
            let preferences = view.configuration().preferences();
            // Full screen would be a window of its own, over any screen.
            let off: &AnyObject = &NSNumber::new_bool(false);
            let _: () = msg_send![
                &preferences,
                setValue: off,
                forKey: &*NSString::from_str("fullScreenEnabled")
            ];
            // It goes on while it lies under the slides, or its window is off
            // the screens. WebKit looks again whether it is seen only as the
            // view hides or shows.
            if view.respondsToSelector(sel!(_setWindowOcclusionDetectionEnabled:)) {
                let _: () = msg_send![view, _setWindowOcclusionDetectionEnabled: false];
                view.setHidden(true);
                view.setHidden(false);
            }
            // Enlarged for a section, it reaches out of its window. WebKit would
            // push what is in it down by as much, as from under a title bar.
            if view.respondsToSelector(sel!(_setAutomaticallyAdjustsContentInsets:)) {
                let _: () = msg_send![view, _setAutomaticallyAdjustsContentInsets: false];
            }
            if view.respondsToSelector(sel!(_setTopContentInset:)) {
                let _: () = msg_send![view, _setTopContentInset: 0.0_f64];
            }
        }
    })
}

pub fn can_go_back(page: &Webview, tell: impl FnOnce(bool) + Send + 'static) -> tauri::Result<()> {
    // SAFETY: on the main thread (with_view).
    with_view(page, move |view| tell(unsafe { view.canGoBack() }))
}

/// The page's picture, no wider than `width` (0: as wide as it is).
pub fn take_picture(
    page: &Webview,
    width: u32,
    anew: bool,
    take: impl FnOnce(Option<Taken>) + Send + 'static,
) -> tauri::Result<()> {
    with_view(page, move |view| {
        let Some(main_thread) = MainThreadMarker::new() else {
            return take(None);
        };
        // SAFETY: on the main thread, which the block comes back to as well.
        unsafe {
            let how = WKSnapshotConfiguration::new(main_thread);
            how.setAfterScreenUpdates(anew);
            if width > 0 {
                // In points; the picture has as many pixels as the screen gives them.
                let scale = view
                    .window()
                    .map_or(1.0, |window| window.backingScaleFactor());
                let wide = (f64::from(width) / scale).min(view.frame().size.width);
                how.setSnapshotWidth(Some(&NSNumber::new_f64(wide)));
            }
            let take = std::cell::Cell::new(Some(take));
            let done = RcBlock::new(move |image: *mut NSImage, _error: *mut NSError| {
                if let Some(take) = take.take() {
                    take(image.as_ref().and_then(to_picture));
                }
            });
            view.takeSnapshotWithConfiguration_completionHandler(Some(&how), &done);
        }
    })
}

fn to_picture(image: &NSImage) -> Option<Taken> {
    // SAFETY: the picture is drawn into memory that outlives the context.
    unsafe {
        let drawn: Retained<CGImage> =
            image.CGImageForProposedRect_context_hints(null_mut(), None, None)?;
        let (width, height) = (CGImage::width(Some(&drawn)), CGImage::height(Some(&drawn)));
        let stride = width * 4;
        let mut data = vec![0u8; stride * height];
        let space = CGColorSpace::new_device_rgb()?;
        // BGRA in memory: 32-bit little-endian with the alpha first.
        let info = CGImageAlphaInfo::PremultipliedFirst.0 | CGImageByteOrderInfo::Order32Little.0;
        let context = CGBitmapContextCreate(
            data.as_mut_ptr().cast(),
            width,
            height,
            8,
            stride,
            Some(&space),
            info,
        )?;
        let whole = CGRect::new(
            CGPoint::new(0.0, 0.0),
            CGSize::new(width as f64, height as f64),
        );
        CGContext::draw_image(Some(&context), whole, Some(&drawn));
        drop(context);
        Some(Taken {
            width: width as u32,
            height: height as u32,
            pixels: Pixels::Cpu {
                data,
                stride,
                format: PixelFormat::Bgra,
            },
        })
    }
}

pub fn send_input(page: &Webview, input: Input) -> tauri::Result<()> {
    with_view(page, move |view| match input {
        Input::Move { x, y } => mouse(view, NSEventType::MouseMoved, x, y, 0),
        Input::Down { x, y, clicks } => {
            mouse(view, NSEventType::MouseMoved, x, y, 0);
            mouse(view, NSEventType::LeftMouseDown, x, y, clicks);
        }
        Input::Up { x, y, clicks } => mouse(view, NSEventType::LeftMouseUp, x, y, clicks),
        Input::Wheel { x, y, dx, dy } => wheel(view, x, y, dx, dy),
        Input::Text { text } => write(view, &text),
        Input::Key {
            key,
            shift,
            command,
        } => press(view, key, shift, command),
    })
}

/// A point of the page in its window's coordinates, which grow upwards.
fn point(view: &WKWebView, x: f64, y: f64) -> NSPoint {
    let size = view.bounds().size;
    let y = if view.isFlipped() { y } else { 1.0 - y };
    view.convertPoint_toView(NSPoint::new(x * size.width, y * size.height), None)
}

fn mouse(view: &WKWebView, kind: NSEventType, x: f64, y: f64, clicks: u32) {
    let Some(window) = view.window() else { return };
    let pressure = if kind == NSEventType::LeftMouseDown {
        1.0
    } else {
        0.0
    };
    let event = NSEvent::mouseEventWithType_location_modifierFlags_timestamp_windowNumber_context_eventNumber_clickCount_pressure(
        kind,
        point(view, x, y),
        NSEventModifierFlags::empty(),
        NSProcessInfo::processInfo().systemUptime(),
        window.windowNumber(),
        None,
        0,
        clicks as isize,
        pressure,
    );
    let Some(event) = event else { return };
    match kind {
        NSEventType::LeftMouseDown => view.mouseDown(&event),
        NSEventType::LeftMouseUp => view.mouseUp(&event),
        _ => view.mouseMoved(&event),
    }
}

/// Made here and handed over; never posted, so the desktop's own pointer and
/// what is under it know nothing of it.
fn wheel(view: &WKWebView, x: f64, y: f64, dx: f64, dy: f64) {
    let event = CGEvent::new_scroll_wheel_event2(
        None,
        CGScrollEventUnit::Pixel,
        2,
        -dy.round() as i32,
        -dx.round() as i32,
        0,
    );
    let Some(event) = event else { return };
    if let Some(window) = view.window() {
        // Quartz measures from the top of the main screen.
        let at = window.convertPointToScreen(point(view, x, y));
        let top = NSScreen::screens(MainThreadMarker::new().unwrap())
            .firstObject()
            .map_or(0.0, |screen| screen.frame().size.height);
        CGEvent::set_location(Some(&event), CGPoint::new(at.x, top - at.y));
    }
    if let Some(event) = NSEvent::eventWithCGEvent(&event) {
        view.scrollWheel(&event);
    }
}

fn write(view: &WKWebView, text: &str) {
    for (index, line) in text.split('\n').enumerate() {
        if index > 0 {
            press(view, Key::Enter, false, false);
        }
        if line.is_empty() {
            continue;
        }
        let nowhere = NSRange::new(NSNotFound as usize, 0);
        // SAFETY: WKWebView takes text input; the text is a string, as it wants.
        unsafe {
            let _: () = msg_send![
                view,
                insertText: &*NSString::from_str(line),
                replacementRange: nowhere
            ];
        }
    }
}

/// What AppKit calls each key: its code on the keyboard and its character.
fn key_of(key: Key) -> (u16, &'static str) {
    match key {
        Key::Enter => (36, "\r"),
        Key::Tab => (48, "\t"),
        Key::Backspace => (51, "\u{7f}"),
        Key::Delete => (117, "\u{f728}"),
        Key::ArrowLeft => (123, "\u{f702}"),
        Key::ArrowRight => (124, "\u{f703}"),
        Key::ArrowUp => (126, "\u{f700}"),
        Key::ArrowDown => (125, "\u{f701}"),
        Key::Home => (115, "\u{f729}"),
        Key::End => (119, "\u{f72b}"),
        Key::PageUp => (116, "\u{f72c}"),
        Key::PageDown => (121, "\u{f72d}"),
        Key::SelectAll => (0, "a"),
    }
}

fn press(view: &WKWebView, key: Key, shift: bool, command: bool) {
    if key == Key::SelectAll {
        // A menu's shortcut on a Mac, which a key alone would not reach.
        // SAFETY: WKWebView answers the standard editing actions.
        unsafe {
            let _: () = msg_send![view, selectAll: None::<&AnyObject>];
        }
        return;
    }
    let (code, character) = key_of(key);
    let characters = NSString::from_str(character);
    let mut flags = NSEventModifierFlags::empty();
    flags.set(NSEventModifierFlags::Shift, shift);
    flags.set(NSEventModifierFlags::Command, command);
    for kind in [NSEventType::KeyDown, NSEventType::KeyUp] {
        let event = NSEvent::keyEventWithType_location_modifierFlags_timestamp_windowNumber_context_characters_charactersIgnoringModifiers_isARepeat_keyCode(
            kind,
            NSPoint::new(0.0, 0.0),
            flags,
            NSProcessInfo::processInfo().systemUptime(),
            // Of no window: WebKit sends a key the page has no use for through
            // the app once more, and the app's own page would get it there.
            0,
            None,
            &characters,
            &characters,
            false,
            code,
        );
        let Some(event) = event else { return };
        if kind == NSEventType::KeyDown {
            view.keyDown(&event);
        } else {
            view.keyUp(&event);
        }
    }
}
