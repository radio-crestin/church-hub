//! A web page and the app's page of one window: which of them lies over the
//! other, and where. Also run on its own, in each system's web view, by
//! crates/web-page-check.

use super::section::{Lies, View, NOTHING};
use super::system;
#[cfg(windows)]
use super::system::lies_so;
use crate::page_area::LogicalRect;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc;
use std::time::{Duration, Instant};
use tauri::webview::WebviewBuilder;
use tauri::{Manager, Webview, Window};

/// A page that is busy answers late, and is asked again.
const TOLD_WITHIN: Duration = Duration::from_secs(2);
/// A whole page is shown by then, whether or not it told that it is drawn: the
/// screens don't stay dark for it. A section never is: beside it lies the rest.
const WHOLE_SHOWN_AFTER: Duration = Duration::from_secs(10);
/// From what a page has drawn to the same on its window.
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
    page.eval(KEEP_SCROLLED)?;
    system::put_zoomed(page, lies.page, lies.zoom)?;
    let page = page.clone();
    let started = Instant::now();
    std::thread::spawn(move || {
        let mut look = next_look();
        while is_last() {
            let is_late = lies.seen.is_none() && started.elapsed() > WHOLE_SHOWN_AFTER;
            if !is_late {
                match drawn(&page, look) {
                    Some(drawn) if lies_so(&page, lies, drawn) => {}
                    // It drew itself as it was before.
                    Some(_) => {
                        look = next_look();
                        continue;
                    }
                    None => continue,
                }
            }
            std::thread::sleep(A_FRAME);
            println!(
                "[web-page] {} is drawn anew after {} ms{}",
                page.label(),
                started.elapsed().as_millis(),
                if is_late { ", as far as is known" } else { "" }
            );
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

/// A page that is still busy with one change can get the next one's zoom before its
/// size. Less zoom in a large view leaves it too short to stay scrolled as far down
/// as it was: it goes back there, by the first of several changes in a row.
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

/// How a page was laid out when it drew itself: its width in its own pixels, and
/// how many of the screen's each of them is.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Drawn {
    pub width: f64,
    pub ratio: f64,
}

/// Each look at a page has a number, for it to tell them apart.
fn next_look() -> u64 {
    static LOOKS: AtomicU64 = AtomicU64::new(0);
    LOOKS.fetch_add(1, Ordering::Relaxed)
}

/// How a page has drawn itself since this look at it began, once it has. Only the
/// page can tell: a picture of it is of its new size before its window shows it.
fn drawn(page: &Webview, look: u64) -> Option<Drawn> {
    let (sender, told) = mpsc::channel();
    page.eval_with_callback(format!("({TELL_DRAWN})({look})"), move |answer| {
        let _ = sender.send(answer);
    })
    .ok()?;
    let answer = told.recv_timeout(TOLD_WITHIN).unwrap_or_default();
    match serde_json::from_str::<Option<(f64, f64)>>(&answer) {
        Ok(Some((width, ratio))) => Some(Drawn { width, ratio }),
        _ => {
            std::thread::sleep(A_FRAME);
            None
        }
    }
}

/// Whether a page drew itself where it lies. WebKit tells a page of its zoom before
/// its size, and leaves the zoom out of its ratio.
#[cfg(not(windows))]
fn lies_so(_: &Webview, lies: Lies, drawn: Drawn) -> bool {
    (drawn.width - lies.page.width / lies.zoom).abs() < 1.5
}

/// A browser starts the third frame once the first is on its way to the screen.
const TELL_DRAWN: &str = "(look) => {
    const key = Symbol.for('church-hub-drawn')
    if (window[key]?.look !== look) {
        const mine = (window[key] = { look, drawn: null })
        requestAnimationFrame(() => {
            const drawn = [innerWidth, devicePixelRatio]
            requestAnimationFrame(() => requestAnimationFrame(() => {
                mine.drawn = drawn
            }))
        })
    }
    return window[key].drawn
}";
