//! Windows (WebView2): what a web page on the screens needs of its web view.
//! Clicks, keys and pictures go through the browser's own DevTools protocol,
//! which reaches that page alone: no window comes forward, nothing touches the
//! computer's pointer or keyboard.

use super::messages::{Input, Key, Trouble};
use super::page_proxy::PageProxy;
use super::picture::Taken;
use crate::page_area::LogicalRect;
use crate::screen_capture::frame::{PixelFormat, Pixels};
use base64::Engine;
use serde_json::{json, Value};
use std::cell::Cell;
use std::rc::Rc;
use tauri::webview::WebviewBuilder;
use tauri::{AppHandle, Url, Webview, Wry};
use webview2_com::Microsoft::Web::WebView2::Win32::{
    ICoreWebView2, ICoreWebView2Controller, ICoreWebView2NavigationCompletedEventArgs2,
    ICoreWebView2Settings4, ICoreWebView2_10, ICoreWebView2_8, COREWEBVIEW2_PROCESS_FAILED_KIND,
    COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED,
    COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED, COREWEBVIEW2_WEB_ERROR_STATUS,
    COREWEBVIEW2_WEB_ERROR_STATUS_OPERATION_CANCELED, COREWEBVIEW2_WEB_ERROR_STATUS_UNKNOWN,
    COREWEBVIEW2_WEB_ERROR_STATUS_VALID_AUTHENTICATION_CREDENTIALS_REQUIRED,
};
use webview2_com::{
    take_pwstr, BasicAuthenticationRequestedEventHandler,
    CallDevToolsProtocolMethodCompletedHandler, DevToolsProtocolEventReceivedEventHandler,
    NavigationCompletedEventHandler, NavigationStartingEventHandler, ProcessFailedEventHandler,
};
use windows::core::{Interface, HSTRING, PWSTR};
use windows::Win32::Foundation::{HWND, RECT};
use windows::Win32::Graphics::Gdi::{CreateRectRgn, SetWindowRgn};
use windows::Win32::UI::WindowsAndMessaging::{
    GetClientRect, GetParent, SetWindowPos, HWND_BOTTOM, HWND_TOP, SWP_NOACTIVATE, SWP_NOMOVE,
    SWP_NOSIZE, SWP_NOZORDER,
};

/// Runs `act` with the page's controller, on the main thread. A browser that
/// refuses is written down: the page then stays as it was.
fn with_page(
    page: &Webview,
    act: impl FnOnce(&ICoreWebView2Controller) -> windows::core::Result<()> + Send + 'static,
) -> tauri::Result<()> {
    page.with_webview(move |page| {
        if let Err(e) = act(&page.controller()) {
            println!("[web-page] WebView2: {e}");
        }
    })
}

/// The page lies in a window of its own inside the app's.
fn order(page: &Webview, below: bool) -> tauri::Result<()> {
    with_page(page, move |controller| {
        let mut window = HWND::default();
        // SAFETY: a live controller, on the thread that made it.
        unsafe {
            controller.ParentWindow(&mut window)?;
            SetWindowPos(
                window,
                Some(if below { HWND_BOTTOM } else { HWND_TOP }),
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            )
        }
    })
}

pub fn cover(page: &Webview) -> tauri::Result<()> {
    order(page, true)
}

pub fn uncover(page: &Webview) -> tauri::Result<()> {
    order(page, false)
}

/// Lays the page at `rect` and at `zoom` in one step: a site that would look
/// otherwise at another width never sees one.
pub fn put_zoomed(page: &Webview, rect: LogicalRect, zoom: f64) -> tauri::Result<()> {
    let scale = page.window().scale_factor()?;
    let position = rect.position().to_physical::<i32>(scale);
    let size = rect.size().to_physical::<i32>(scale);
    with_page(page, move |controller| {
        let mut window = HWND::default();
        let bounds = RECT {
            left: 0,
            top: 0,
            right: size.width,
            bottom: size.height,
        };
        // SAFETY: a live controller, on the thread that made it.
        unsafe {
            controller.SetBoundsAndZoomFactor(bounds, zoom)?;
            controller.ParentWindow(&mut window)?;
            SetWindowPos(
                window,
                None,
                position.x,
                position.y,
                size.width,
                size.height,
                SWP_NOZORDER | SWP_NOACTIVATE,
            )
        }
    })
}

/// Only `seen` of the page is drawn, from its own corner; None: all of it.
pub fn show_part(page: &Webview, seen: Option<LogicalRect>) -> tauri::Result<()> {
    let scale = page.window().scale_factor()?;
    with_page(page, move |controller| {
        let mut window = HWND::default();
        // Inwards: not a line of what is beside it.
        let region = seen.map(|seen| {
            let from = |at: f64| (at * scale).ceil() as i32;
            let to = |at: f64| (at * scale).floor() as i32;
            // SAFETY: plain numbers.
            unsafe {
                CreateRectRgn(
                    from(seen.x),
                    from(seen.y),
                    to(seen.x + seen.width),
                    to(seen.y + seen.height),
                )
            }
        });
        // SAFETY: a live controller, on the thread that made it; the window
        // keeps the region.
        unsafe {
            controller.ParentWindow(&mut window)?;
            SetWindowRgn(window, region, true);
        }
        Ok(())
    })
}

fn mute(controller: &ICoreWebView2Controller, muted: bool) -> windows::core::Result<()> {
    // SAFETY: a live controller, on the thread that made it.
    unsafe {
        controller
            .CoreWebView2()?
            .cast::<ICoreWebView2_8>()?
            .SetIsMuted(muted)
    }
}

pub fn set_sound(page: &Webview, on: bool) -> tauri::Result<()> {
    with_page(page, move |controller| mute(controller, !on))
}

/// Silent until the screens show it, with no window, menu or key of the browser's
/// own. It says what went `wrong`.
pub fn harden(page: &Webview, wrong: impl Fn(Trouble) + Send + 'static) -> tauri::Result<()> {
    with_page(page, move |controller| {
        mute(controller, true)?;
        let wrong = std::rc::Rc::new(wrong);
        let mut token = 0;
        // SAFETY: a live controller, on the thread that made it.
        unsafe {
            let page = controller.CoreWebView2()?;
            let settings = page.Settings()?;
            settings.SetAreDefaultScriptDialogsEnabled(false)?;
            settings.SetAreDefaultContextMenusEnabled(false)?;
            settings.SetAreDevToolsEnabled(false)?;
            settings.SetIsStatusBarEnabled(false)?;
            settings.SetIsBuiltInErrorPageEnabled(false)?;
            let settings: ICoreWebView2Settings4 = settings.cast()?;
            settings.SetIsGeneralAutofillEnabled(false)?;
            settings.SetIsPasswordAutosaveEnabled(false)?;

            let cancel = BasicAuthenticationRequestedEventHandler::create(Box::new(|_, asked| {
                asked.map_or(Ok(()), |asked| asked.SetCancel(true))
            }));
            page.cast::<ICoreWebView2_10>()?
                .add_BasicAuthenticationRequested(&cancel, &mut token)?;

            let not_loaded = wrong.clone();
            let arrived = NavigationCompletedEventHandler::create(Box::new(move |page, end| {
                let (Some(page), Some(end)) = (page, end) else {
                    return Ok(());
                };
                let mut is_there = windows::core::BOOL::default();
                let mut why = COREWEBVIEW2_WEB_ERROR_STATUS::default();
                end.IsSuccess(&mut is_there)?;
                end.WebErrorStatus(&mut why)?;
                let mut answer = 0;
                end.cast::<ICoreWebView2NavigationCompletedEventArgs2>()?
                    .HttpStatusCode(&mut answer)?;
                // An answer such as 404 has a page of its own; what was stopped
                // on the way stays where it was.
                let stopped = [
                    COREWEBVIEW2_WEB_ERROR_STATUS_UNKNOWN,
                    COREWEBVIEW2_WEB_ERROR_STATUS_OPERATION_CANCELED,
                    COREWEBVIEW2_WEB_ERROR_STATUS_VALID_AUTHENTICATION_CREDENTIALS_REQUIRED,
                ];
                if is_there.as_bool() || answer != 0 || stopped.contains(&why) {
                    return Ok(());
                }
                not_loaded(Trouble::NotLoaded);
                // The browser has left the page for an empty one.
                page.GoBack()
            }));
            page.add_NavigationCompleted(&arrived, &mut token)?;

            let ended = ProcessFailedEventHandler::create(Box::new(move |_, failure| {
                let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
                if let Some(failure) = failure {
                    failure.ProcessFailedKind(&mut kind)?;
                }
                if kind == COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED
                    || kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED
                {
                    wrong(Trouble::Gone);
                }
                Ok(())
            }));
            page.add_ProcessFailed(&ended, &mut token)
        }
    })
}

/// All that the page loads goes through `proxy` (page_proxy.rs): this
/// computer's own addresses too, which the browser would leave out. A
/// navigation that is refused (guard_frames, on_navigation) is only never
/// shown: "GET HTTP requests may happen, while the host is responding"
/// (NavigationStarting's documentation). The proxy lets none of them in. The
/// first two arguments are wry's own, which these stand in for.
pub fn through_proxy(
    _: &AppHandle,
    page: WebviewBuilder<Wry>,
    proxy: PageProxy,
    _: &[String],
) -> Result<WebviewBuilder<Wry>, String> {
    Ok(page.additional_browser_args(&format!(
        "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection \
         --autoplay-policy=no-user-gesture-required \
         --proxy-server={} --proxy-bypass-list=<-loopback>",
        proxy.address()
    )))
}

/// The browser asks the app about the page itself only (on_navigation); its
/// frames go where it `may_go` too.
pub fn guard_frames(
    page: &Webview,
    may_go: impl Fn(&Url) -> bool + Send + 'static,
) -> tauri::Result<()> {
    with_page(page, move |controller| {
        let starting = NavigationStartingEventHandler::create(Box::new(move |_, frame| {
            let Some(frame) = frame else { return Ok(()) };
            let mut address = PWSTR::null();
            // SAFETY: live arguments, on the thread that made the page.
            unsafe { frame.Uri(&mut address)? };
            if !take_pwstr(address).parse().is_ok_and(|url| may_go(&url)) {
                unsafe { frame.SetCancel(true)? };
            }
            Ok(())
        }));
        let mut token = 0;
        // SAFETY: a live controller, on the thread that made it.
        unsafe {
            controller
                .CoreWebView2()?
                .add_FrameNavigationStarting(&starting, &mut token)
        }
    })
}

pub fn can_go_back(page: &Webview, tell: impl FnOnce(bool) + Send + 'static) -> tauri::Result<()> {
    with_page(page, move |controller| {
        let mut can = windows::core::BOOL::default();
        // SAFETY: a live controller, on the thread that made it.
        unsafe { controller.CoreWebView2()?.CanGoBack(&mut can)? };
        tell(can.as_bool());
        Ok(())
    })
}

/// Asks the page's DevTools; `answer` gets what they say, None on a refusal.
fn ask(
    page: &ICoreWebView2,
    method: &str,
    params: &Value,
    answer: impl FnOnce(Option<Value>) + 'static,
) -> windows::core::Result<()> {
    let handler =
        CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |result, text| {
            answer(result.ok().and_then(|()| serde_json::from_str(&text).ok()));
            Ok(())
        }));
    // SAFETY: a live page, on the thread that made it; both strings outlive the call.
    unsafe {
        page.CallDevToolsProtocolMethod(
            &HSTRING::from(method),
            &HSTRING::from(params.to_string()),
            &handler,
        )
    }
}

/// The page's picture, no wider than `width` (0: as wide as it is).
pub fn take_picture(
    page: &Webview,
    width: u32,
    _anew: bool,
    take: impl FnOnce(Option<Taken>) + Send + 'static,
) -> tauri::Result<()> {
    with_page(page, move |controller| {
        let mut bounds = RECT::default();
        // SAFETY: a live controller, on the thread that made it.
        let browser = unsafe {
            controller.Bounds(&mut bounds)?;
            controller.CoreWebView2()?
        };
        let wide = (bounds.right - bounds.left).max(1);
        if width > 0 && is_enlarged(controller, wide)? && casts_answer() {
            return take_scaled(&browser, width.min(wide as u32), take);
        }
        let scale = if width == 0 {
            1.0
        } else {
            (f64::from(width) / f64::from(wide)).min(1.0)
        };
        let how = json!({ "format": "jpeg", "quality": 80, "optimizeForSpeed": true });
        ask(&browser, "Page.captureScreenshot", &how, move |answer| {
            // Unpacked on a thread of its own: this one draws every window.
            std::thread::spawn(move || take(answer.and_then(|said| to_picture(&said, scale))));
        })
    })
}

/// A page laid larger than its window, for its section.
fn is_enlarged(controller: &ICoreWebView2Controller, width: i32) -> windows::core::Result<bool> {
    let mut window = HWND::default();
    let mut place = RECT::default();
    // SAFETY: a live controller, on the thread that made it.
    unsafe {
        controller.ParentWindow(&mut window)?;
        GetClientRect(GetParent(window)?, &mut place)?;
    }
    Ok(width > place.right - place.left)
}

thread_local! {
    /// The screencasts asked for since the last one that came.
    static CASTS_ASKED: Cell<u32> = const { Cell::new(0) };
}

/// A browser that sent none of the last few sends none.
fn casts_answer() -> bool {
    CASTS_ASKED.get() < 5
}

/// The page as it is drawn now, no wider than `width`: a screencast of one frame.
/// A screenshot of an enlarged page would take several times as long. `tell`
/// gets the frame, as the browser says it.
fn cast(
    page: &ICoreWebView2,
    width: u32,
    tell: impl FnOnce(&str) + 'static,
) -> windows::core::Result<()> {
    CASTS_ASKED.set(CASTS_ASKED.get() + 1);
    let tell = Cell::new(Some(tell));
    // SAFETY: a live page, on the thread that made it, which its events come to.
    unsafe {
        let frames =
            page.GetDevToolsProtocolEventReceiver(&HSTRING::from("Page.screencastFrame"))?;
        let token = Rc::new(Cell::new(0));
        let (browser, receiver, own) = (page.clone(), frames.clone(), token.clone());
        let handler =
            DevToolsProtocolEventReceivedEventHandler::create(Box::new(move |_, frame| {
                let Some(tell) = tell.take() else {
                    return Ok(());
                };
                CASTS_ASKED.set(0);
                receiver.remove_DevToolsProtocolEventReceived(own.get())?;
                ask(&browser, "Page.stopScreencast", &json!({}), |_| {})?;
                let mut said = PWSTR::null();
                if let Some(frame) = frame {
                    frame.ParameterObjectAsJson(&mut said)?;
                }
                tell(&take_pwstr(said));
                Ok(())
            }));
        let mut given = 0;
        frames.add_DevToolsProtocolEventReceived(&handler, &mut given)?;
        token.set(given);
    }
    let how = json!({
        "format": "jpeg",
        "quality": 80,
        "maxWidth": width,
        // Its width is what counts: a page is never this tall.
        "maxHeight": width * 4,
        "everyNthFrame": 1,
    });
    ask(page, "Page.startScreencast", &how, |_| {})
}

/// The picture of an enlarged page, `width` wide, made smaller by the browser.
fn take_scaled(
    page: &ICoreWebView2,
    width: u32,
    take: impl FnOnce(Option<Taken>) + Send + 'static,
) -> windows::core::Result<()> {
    cast(page, width, move |said| {
        let said = said.to_string();
        std::thread::spawn(move || {
            let frame = serde_json::from_str(&said).ok();
            let picture = frame.and_then(|frame| to_picture(&frame, 1.0));
            // One asked for by `drawn_width` at the same time is far smaller.
            take(picture.filter(|picture| picture.width + 2 >= width));
        });
    })
}

/// How wide the page has drawn itself, in its window's own measure. Told at once,
/// however large it is: a picture of all of it can take seconds.
pub fn drawn_width(
    page: &Webview,
    tell: impl FnOnce(Option<f64>) + Send + 'static,
) -> tauri::Result<()> {
    let scale = page.window().scale_factor()?;
    with_page(page, move |controller| {
        // SAFETY: a live controller, on the thread that made it.
        let browser = unsafe { controller.CoreWebView2()? };
        if casts_answer() {
            return cast(&browser, 64, move |said| {
                let frame: Option<Value> = serde_json::from_str(said).ok();
                tell(frame.and_then(|frame| frame["metadata"]["deviceWidth"].as_f64()));
            });
        }
        let how = json!({ "format": "jpeg", "quality": 1, "optimizeForSpeed": true });
        ask(&browser, "Page.captureScreenshot", &how, move |answer| {
            let size = answer.and_then(|said| {
                let jpeg = std::io::Cursor::new(jpeg_of(&said)?);
                image::ImageReader::with_format(jpeg, image::ImageFormat::Jpeg)
                    .into_dimensions()
                    .ok()
            });
            tell(size.map(|(width, _)| f64::from(width) / scale));
        })
    })
}

fn jpeg_of(answer: &Value) -> Option<Vec<u8>> {
    base64::engine::general_purpose::STANDARD
        .decode(answer.get("data")?.as_str()?)
        .ok()
}

fn to_picture(answer: &Value, scale: f64) -> Option<Taken> {
    let picture = image::load_from_memory_with_format(&jpeg_of(answer)?, image::ImageFormat::Jpeg)
        .ok()?
        .to_rgba8();
    let picture = if scale < 1.0 {
        let to = |size: u32| ((f64::from(size) * scale).round() as u32).max(1);
        let (width, height) = (to(picture.width()), to(picture.height()));
        image::imageops::thumbnail(&picture, width, height)
    } else {
        picture
    };
    Some(Taken {
        width: picture.width(),
        height: picture.height(),
        pixels: Pixels::Cpu {
            stride: picture.width() as usize * 4,
            data: picture.into_raw(),
            format: PixelFormat::Rgba,
        },
    })
}

pub fn send_input(page: &Webview, input: Input) -> tauri::Result<()> {
    with_page(page, move |controller| {
        let mut bounds = RECT::default();
        let mut zoom = 1.0;
        let mut scale = 1.0;
        // SAFETY: a live controller, on the thread that made it.
        let browser = unsafe {
            controller.Bounds(&mut bounds)?;
            controller.ZoomFactor(&mut zoom)?;
            controller
                .cast::<webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Controller3>()?
                .RasterizationScale(&mut scale)?;
            controller.CoreWebView2()?
        };
        // DevTools count in the page's own pixels, before its zoom.
        let size = |from: i32, to: i32| f64::from(to - from) / scale / zoom;
        let (width, height) = (
            size(bounds.left, bounds.right),
            size(bounds.top, bounds.bottom),
        );
        for (method, params) in calls_for(input, width, height) {
            ask(&browser, method, &params, |_| {})?;
        }
        Ok(())
    })
}

/// The DevTools calls that do `input` on a page of `width` by `height`.
fn calls_for(input: Input, width: f64, height: f64) -> Vec<(&'static str, Value)> {
    const MOUSE: &str = "Input.dispatchMouseEvent";
    const KEY: &str = "Input.dispatchKeyEvent";
    let mouse =
        |kind: &str, x: f64, y: f64| json!({ "type": kind, "x": x * width, "y": y * height });
    let button = |kind: &str, x: f64, y: f64, clicks: u32| {
        let mut event = mouse(kind, x, y);
        event["button"] = json!("left");
        event["clickCount"] = json!(clicks);
        event
    };
    match input {
        Input::Move { x, y } => vec![(MOUSE, mouse("mouseMoved", x, y))],
        Input::Down { x, y, clicks } => vec![
            (MOUSE, mouse("mouseMoved", x, y)),
            (MOUSE, button("mousePressed", x, y, clicks)),
        ],
        Input::Up { x, y, clicks } => vec![(MOUSE, button("mouseReleased", x, y, clicks))],
        Input::Wheel { x, y, dx, dy } => {
            let mut event = mouse("mouseWheel", x, y);
            event["deltaX"] = json!(dx);
            event["deltaY"] = json!(dy);
            vec![(MOUSE, event)]
        }
        Input::Text { text } => vec![("Input.insertText", json!({ "text": text }))],
        Input::Key {
            key,
            shift,
            command,
        } => {
            let command = command || key == Key::SelectAll;
            // DevTools' bits: 2 is Ctrl, 8 is Shift.
            let modifiers = u32::from(command) * 2 + u32::from(shift) * 8;
            let (name, code, text) = key_of(key);
            let mut down = json!({
                "type": if text.is_empty() { "rawKeyDown" } else { "keyDown" },
                "key": name,
                "code": if key == Key::SelectAll { "KeyA" } else { name },
                "windowsVirtualKeyCode": code,
                "modifiers": modifiers,
            });
            let mut up = down.clone();
            up["type"] = json!("keyUp");
            if !text.is_empty() {
                down["text"] = json!(text);
            }
            if key == Key::SelectAll {
                down["commands"] = json!(["selectAll"]);
            }
            vec![(KEY, down), (KEY, up)]
        }
    }
}

/// A key's name on the web, its Windows code, and the text it writes.
fn key_of(key: Key) -> (&'static str, u32, &'static str) {
    match key {
        Key::Enter => ("Enter", 13, "\r"),
        Key::Tab => ("Tab", 9, ""),
        Key::Backspace => ("Backspace", 8, ""),
        Key::Delete => ("Delete", 46, ""),
        Key::ArrowLeft => ("ArrowLeft", 37, ""),
        Key::ArrowUp => ("ArrowUp", 38, ""),
        Key::ArrowRight => ("ArrowRight", 39, ""),
        Key::ArrowDown => ("ArrowDown", 40, ""),
        Key::Home => ("Home", 36, ""),
        Key::End => ("End", 35, ""),
        Key::PageUp => ("PageUp", 33, ""),
        Key::PageDown => ("PageDown", 34, ""),
        Key::SelectAll => ("a", 65, ""),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_click_lands_where_it_was_made() {
        let input = Input::Down {
            x: 0.5,
            y: 0.25,
            clicks: 1,
        };
        let calls = calls_for(input, 1280.0, 720.0);
        assert_eq!(calls[1].1["x"], json!(640.0));
        assert_eq!(calls[1].1["y"], json!(180.0));
        assert_eq!(calls[1].1["type"], json!("mousePressed"));
    }

    #[test]
    fn text_is_written_whole_and_keys_go_down_and_up() {
        let text = Input::Text {
            text: "Pâine și vin".into(),
        };
        assert_eq!(
            calls_for(text, 1.0, 1.0)[0].1["text"],
            json!("Pâine și vin")
        );
        let enter = Input::Key {
            key: Key::Enter,
            shift: false,
            command: false,
        };
        let kinds: Vec<_> = calls_for(enter, 1.0, 1.0)
            .iter()
            .map(|(_, event)| event["type"].clone())
            .collect();
        assert_eq!(kinds, [json!("keyDown"), json!("keyUp")]);
    }
}
