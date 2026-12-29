//! Tries the desktop app's own code for web pages on the projector in this
//! system's web view, off the screens, without a sound and without the
//! keyboard: a page lies under the app's, and is pictured, clicked, typed in
//! and scrolled there. Says what worked; ends with 1 when something did not.

#[cfg(target_os = "linux")]
mod on_window;
mod site;
mod web_page;

mod commands {
    /// The app's, which page_area.rs reads (src/commands.rs).
    pub struct ZoomState {
        pub zoom_levels: parking_lot::Mutex<std::collections::HashMap<String, f64>>,
    }
}
mod screen_capture {
    pub mod frame {
        pub enum PixelFormat {
            Bgra,
            Rgba,
        }
        pub enum Pixels {
            Cpu {
                data: Vec<u8>,
                stride: usize,
                format: PixelFormat,
            },
        }
    }
}
#[path = "../../../src/page_area.rs"]
#[allow(dead_code)]
mod page_area;
#[cfg(target_os = "linux")]
#[path = "../../../src/page_overlay.rs"]
#[allow(dead_code)]
mod page_overlay;

use page_area::LogicalRect;
use screen_capture::frame::{PixelFormat, Pixels};
use site::Site;
use std::sync::mpsc;
use std::time::Duration;
use tauri::webview::WebviewBuilder;
use tauri::{AppHandle, Url, Webview, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use web_page::messages::{Input, Key};
use web_page::{blocked_address::is_blocked, harden::NO_DIALOGS_SCRIPT, layers, system};

const SIZE: LogicalRect = LogicalRect {
    x: 0.0,
    y: 0.0,
    width: 960.0,
    height: 540.0,
};
/// What a page is made at while no projector is open: the screen's own size.
const SCREEN: LogicalRect = LogicalRect {
    width: 1600.0,
    height: 900.0,
    ..SIZE
};
/// Where no screen is; a Linux desk of its own has nowhere else.
const OFF_SCREEN: f64 = if cfg!(target_os = "linux") {
    0.0
} else {
    -30_000.0
};

fn main() {
    #[allow(unused_mut)]
    let mut app = tauri::Builder::default()
        .setup(|app| {
            let app = app.handle().clone();
            std::thread::spawn(move || match check(&app) {
                Ok(()) => app.exit(0),
                Err(why) => {
                    println!("FAILED: {why}");
                    app.exit(1);
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("the check did not start");
    // Before it starts: it never comes forward, nor in the Dock.
    #[cfg(target_os = "macos")]
    app.set_activation_policy(tauri::ActivationPolicy::Prohibited);
    app.run(|_, _| {});
}

fn text(error: impl std::fmt::Display) -> String {
    error.to_string()
}

fn check(app: &AppHandle) -> Result<(), String> {
    let site = Site::open();
    let window = open_window(app, &site, "projector", SIZE.height)?;
    let page = add_covered(&window, &site)?;
    let (gone_sender, gone) = mpsc::channel();
    system::harden(&page, move || {
        let _ = gone_sender.send(());
    })
    .map_err(text)?;
    #[cfg(windows)]
    system::guard_frames(&page, Vec::new()).map_err(text)?;

    site.hears("loaded 1600x900")?;
    println!("ok: it loads at the screen's size, under the app's page");
    site.hears("drew 120")?;
    println!("ok: it goes on while it is covered");
    move_to(&page, &window)?;
    if site.has_heard("reached the app") {
        return Err("the page ran a command of the app".into());
    }
    println!("ok: it can run no command of the app");
    shows_green(&page)?;
    println!("ok: its picture is taken while it is covered");

    let click = |x: f64, clicks: u32| -> Result<(), String> {
        let y = 0.25;
        send(&page, Input::Down { x, y, clicks })?;
        send(&page, Input::Up { x, y, clicks })
    };
    click(0.25, 1)?;
    site.hears("click true 1")?;
    println!("ok: a click is a person's to the page, and lands where it was made");
    click(0.25, 1)?;
    click(0.25, 2)?;
    site.hears("dblclick")?;
    println!("ok: a double click");

    click(0.75, 1)?;
    let written = "Pâine și vin";
    send(
        &page,
        Input::Text {
            text: written.into(),
        },
    )?;
    site.hears(&format!("field {written}"))?;
    println!("ok: typing, Romanian letters too");

    // The app's own window: larger than the page, and still by then.
    let other = open_window(app, &site, "other", SIZE.height + 80.0)?;
    #[cfg(target_os = "linux")]
    on_window::waits_for(&other, false)?;
    move_to(&page, &other)?;
    // Drawn again there, it takes the keys.
    shows_green(&page)?;
    #[cfg(target_os = "linux")]
    on_window::waits_for(&other, false)?;
    send(&page, Input::Text { text: "!".into() })?;
    site.hears(&format!("field {written}!"))?;
    println!("ok: moved to another window it goes on as it was");
    press(&page, Key::SelectAll, true)?;
    press(&page, Key::Backspace, false)?;
    site.hears("field ")?;
    press(&page, Key::Enter, false)?;
    site.hears("key Enter")?;
    println!("ok: keys");
    let (x, y) = (0.5, 0.75);
    send(
        &page,
        Input::Wheel {
            x,
            y,
            dx: 0.0,
            dy: 400.0,
        },
    )?;
    site.hears("scrolled")?;
    println!("ok: the wheel scrolls it");

    layers::uncover(&page, SIZE)?;
    system::set_sound(&page, true).map_err(text)?;
    shows_green(&page)?;
    #[cfg(target_os = "linux")]
    on_window::waits_for(&other, true)?;
    system::set_sound(&page, false).map_err(text)?;
    layers::cover(&page)?;
    #[cfg(target_os = "linux")]
    on_window::waits_for(&other, false)?;
    println!("ok: it comes up and goes under again");

    if can_go_back(&page)? {
        return Err("a page just opened can go back".into());
    }
    page.navigate(site.address("/second").parse().map_err(text)?)
        .map_err(text)?;
    site.hears("second page")?;
    if !can_go_back(&page)? {
        return Err("a second page can't go back".into());
    }
    println!("ok: it knows when it can go back");
    if site.has_heard("framed") {
        return Err("a frame went to this computer".into());
    }
    println!("ok: a frame of it can't go to this computer");
    if gone.try_recv().is_ok() {
        return Err("its process ended on the way".into());
    }
    Ok(())
}

/// A window with the app's page in it, as the app opens its projectors.
fn open_window(
    app: &AppHandle,
    site: &Site,
    label: &str,
    height: f64,
) -> Result<WebviewWindow, String> {
    let page = WebviewUrl::External(site.address("/app").parse().map_err(text)?);
    let window = WebviewWindowBuilder::new(app, label, page)
        .incognito(true)
        .inner_size(SIZE.width, height)
        .position(OFF_SCREEN, OFF_SCREEN)
        .decorations(false)
        .focused(false)
        .skip_taskbar(true)
        .build()
        .map_err(text)?;
    #[cfg(target_os = "linux")]
    page_overlay::hold_app_page(&window).map_err(text)?;
    Ok(window)
}

/// Under the app's page of its window, as src/web_page/place.rs adds it.
fn add_covered(window: &WebviewWindow, site: &Site) -> Result<Webview, String> {
    let url: Url = site.address("/").parse().map_err(text)?;
    let page = WebviewBuilder::new("web-page-check", WebviewUrl::External(url))
        .focused(false)
        .initialization_script_for_all_frames(NO_DIALOGS_SCRIPT)
        // This one page is this computer's.
        .on_navigation(|url| url.host_str() == Some("127.0.0.1") || !is_blocked(url, &[]));
    #[cfg(target_os = "macos")]
    let page = system::profile(page);
    #[cfg(not(target_os = "macos"))]
    let page = page.incognito(true);
    layers::add_covered(&window.as_ref().window(), page, SCREEN)
}

/// As the app does when a projector window opens or closes: on the main thread.
fn move_to(page: &Webview, window: &WebviewWindow) -> Result<(), String> {
    let (sender, moved) = mpsc::channel();
    let (page, to) = (page.clone(), window.as_ref().window());
    window
        .run_on_main_thread(move || {
            let _ = sender.send(layers::move_covered(&page, &to, SIZE));
        })
        .map_err(text)?;
    moved
        .recv_timeout(Duration::from_secs(10))
        .map_err(text)?
        .map_err(text)
}

/// Input goes one piece after the other, as it comes over the app's link.
fn send(page: &Webview, input: Input) -> Result<(), String> {
    system::send_input(page, input).map_err(text)?;
    std::thread::sleep(Duration::from_millis(60));
    Ok(())
}

fn press(page: &Webview, key: Key, command: bool) -> Result<(), String> {
    let shift = false;
    send(
        page,
        Input::Key {
            key,
            shift,
            command,
        },
    )
}

fn can_go_back(page: &Webview) -> Result<bool, String> {
    let (sender, answer) = mpsc::channel();
    system::can_go_back(page, move |can| {
        let _ = sender.send(can);
    })
    .map_err(text)?;
    answer.recv_timeout(Duration::from_secs(10)).map_err(text)
}

/// The page's picture has its green button in the top left quarter. The first
/// pictures of a page just painted may still be empty.
fn shows_green(page: &Webview) -> Result<(), String> {
    let mut seen = String::from("nothing");
    for _ in 0..40 {
        let (sender, taken) = mpsc::channel();
        system::take_picture(page, 480, move |picture| {
            let _ = sender.send(picture);
        })
        .map_err(text)?;
        if let Ok(Some(picture)) = taken.recv_timeout(Duration::from_secs(5)) {
            let Pixels::Cpu {
                data,
                stride,
                format,
            } = picture.pixels;
            let (x, y) = (picture.width as usize / 8, picture.height as usize / 8);
            let at = y * stride + x * 4;
            let (red, blue) = match format {
                PixelFormat::Rgba => (data[at], data[at + 2]),
                PixelFormat::Bgra => (data[at + 2], data[at]),
            };
            let green = data[at + 1];
            let is_green = green > 150 && red < 90 && blue < 90;
            // As wide to its height as the place it was given.
            let shape = f64::from(picture.width) / f64::from(picture.height);
            if is_green && (shape - SIZE.width / SIZE.height).abs() < 0.02 {
                return Ok(());
            }
            seen = format!(
                "{red},{green},{blue} in {}x{}",
                picture.width, picture.height
            );
        }
        std::thread::sleep(Duration::from_millis(250));
    }
    Err(format!("the page's picture is not as it should be: {seen}"))
}
