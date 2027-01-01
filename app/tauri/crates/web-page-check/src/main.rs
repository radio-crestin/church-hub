//! Tries the desktop app's own code for web pages on the projector in this
//! system's web view, off the screens, without a sound and without the
//! keyboard: a page lies under the app's, and is pictured, clicked, typed in
//! and scrolled there. Says what worked; ends with 1 when something did not.

mod on_window;
mod sections;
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
        #[derive(Clone, Copy)]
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
use tauri::{AppHandle, Manager, Url, Webview, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use web_page::messages::{Input, Key, Trouble};
use web_page::picture::Taken;
use web_page::section::View;
use web_page::{harden::page_view, layers, page_proxy, page_volume::set_volume, system};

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
/// The page as it is, in all of its window.
const WHOLE: View = View {
    place: SIZE,
    zoom: 1.0,
    section: None,
};
/// Where no screen is, so nobody at this computer sees the check. A Linux desk of
/// its own has no such place; and on Windows, where nobody sits at a test
/// machine, it is on the screen: a page there may stand still off it.
fn place_of_windows() -> f64 {
    let is_seen = cfg!(windows) && std::env::var_os("CI").is_some();
    if cfg!(target_os = "linux") || is_seen {
        0.0
    } else {
        -30_000.0
    }
}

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
    let window = open_window(app, &site, "projector", SIZE.height, true)?;
    let page = add_covered(&window, &site)?;
    let (sender, wrong) = mpsc::channel();
    system::harden(&page, move |trouble| {
        let _ = sender.send(trouble);
    })
    .map_err(text)?;
    #[cfg(windows)]
    system::guard_frames(&page, site.guard()).map_err(text)?;

    site.hears("loaded 1600x900")?;
    println!("ok: it loads at the screen's size, under the app's page");
    site.hears("drew 120")?;
    println!("ok: it goes on while it is covered");
    move_to(&page, &window)?;
    if site.has_heard("reached the app") {
        return Err("the page ran a command of the app".into());
    }
    println!("ok: it can run no command of the app");
    let name = site.hears_after("is ")?;
    let own: &[&str] = if cfg!(windows) {
        &["Chrome/", "Edg/"]
    } else {
        &["Version/", "Safari/605"]
    };
    // Google takes a WebKit that says it is Chrome for a robot.
    if !own.iter().all(|part| name.contains(part)) || name.contains("Chrome/") != cfg!(windows) {
        return Err(format!("the page is told of another browser: {name}"));
    }
    println!("ok: it says which browser it is: {name}");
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

    // A projector window as the app opens it (openDisplayWindow.ts): hidden, and
    // shown after 100 ms, when its own page may have no picture yet. Here it never
    // gets one: its web process has ended.
    #[cfg(target_os = "linux")]
    {
        use webkit2gtk::WebViewExt;
        let opening = open_window(app, &site, "opening", SIZE.height, false)?;
        opening
            .with_webview(|app_page| app_page.inner().terminate_web_process())
            .map_err(text)?;
        move_to(&page, &opening)?;
        draws(&page, 90)?;
        std::thread::sleep(Duration::from_millis(100));
        on_window::opens_without_the_page(&opening)?;
        site.hears("drew anew")?;
        println!("ok: it isn't seen where the app's page has no picture");
    }

    // The app's own window: larger than the page, and still by then.
    let other = open_window(app, &site, "other", SIZE.height + 80.0, true)?;
    #[cfg(target_os = "linux")]
    {
        on_window::waits_for(&other, false)?;
        on_window::page_follows_its_window(&other)?;
        println!("ok: the app's page follows its window's size");
    }
    // On Linux typed in at once, before it is laid out there.
    #[cfg(target_os = "linux")]
    move_then(&page, &other, |page| {
        system::send_input(page, Input::Text { text: "!".into() })
    })?;
    #[cfg(not(target_os = "linux"))]
    {
        move_to(&page, &other)?;
        // Drawn again there, it takes the keys.
        shows_green(&page)?;
        send(&page, Input::Text { text: "!".into() })?;
    }
    site.hears(&format!("field {written}!"))?;
    #[cfg(target_os = "linux")]
    draws_unseen(&page, &site, &other, 2)?;
    println!("ok: moved to another window it goes on as it was");
    press(&page, Key::SelectAll, true)?;
    press(&page, Key::Backspace, false)?;
    site.hears("field ")?;
    press(&page, Key::Enter, false)?;
    site.hears("key Enter")?;
    println!("ok: keys");

    // Nothing of the page has the keyboard: it has no use for the key, which
    // is not the app's then either, nor takes the next one with it.
    #[cfg(not(windows))]
    other.as_ref().set_focus().map_err(text)?;
    click(0.25, 1)?;
    press(&page, Key::Backspace, false)?;
    site.hears_again("key Backspace", 2)?;
    click(0.75, 1)?;
    for letter in ["d", "a"] {
        send(
            &page,
            Input::Text {
                text: letter.into(),
            },
        )?;
    }
    site.hears("field da")?;
    if site.has_heard("app key Backspace") {
        return Err("a key the page had no use for went to the app".into());
    }
    println!("ok: a key it has no use for goes nowhere else");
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

    layers::uncover(&page, &WHOLE, &WHOLE, || true)?;
    system::set_sound(&page, true).map_err(text)?;
    shows_green(&page)?;
    #[cfg(target_os = "linux")]
    on_window::waits_for(&other, true)?;
    system::set_sound(&page, false).map_err(text)?;
    sections::check(&page, &other, &site)?;
    layers::cover(&page)?;
    #[cfg(target_os = "linux")]
    draws_unseen(&page, &site, &other, 3)?;
    println!("ok: it comes up and goes under again");

    if can_go_back(&page)? {
        return Err("a page just opened can go back".into());
    }
    page.navigate(site.address("/leads-here").parse().map_err(text)?)
        .map_err(text)?;
    site.hears("page with frames")?;
    if !can_go_back(&page)? {
        return Err("a second page can't go back".into());
    }
    println!("ok: it knows when it can go back");
    for frame in site::FRAMES {
        // On a Mac, WebKit's rules (macos.rs) block it before the app is asked.
        if cfg!(target_os = "macos") && frame == "object" {
            continue;
        }
        site.refuses(frame)?;
    }
    site.lets_nothing_in()?;
    println!("ok: a frame of it can't go to this computer");
    for (way, script) in site.ways_of_the_page() {
        page.eval(script).map_err(text)?;
        site.refuses(way)?;
    }
    page.eval("say('still there')").map_err(text)?;
    site.hears("still there")?;
    site.lets_nothing_in()?;
    println!("ok: nor can the page itself, by a redirect or a new tab either");

    page.navigate(site.address("/second").parse().map_err(text)?)
        .map_err(text)?;
    site.hears("second page")?;
    click_at(&page, 0.25, 0.1)?;
    let place = site.hears_after("list")?;
    let (x, y) = place.split_once(' ').ok_or("the list has no place")?;
    click_at(&page, x.parse().map_err(text)?, y.parse().map_err(text)?)?;
    site.hears("chose Two")?;
    click_at(&page, 0.25, 0.1)?;
    press(&page, Key::ArrowDown, false)?;
    press(&page, Key::Enter, false)?;
    site.hears("chose Three")?;
    println!("ok: a drop-down list is drawn in the page, and chosen from");
    click_at(&page, 0.75, 0.1)?;
    site.hears("third page")?;
    println!("ok: a new tab opens in the page's place");

    page.navigate(site.address("/plays").parse().map_err(text)?)
        .map_err(text)?;
    for player in ["page", "frame"] {
        site.hears(&format!("{player} plays at 0.8"))?;
    }
    set_volume(&page, 50.0).map_err(text)?;
    for player in ["page", "frame"] {
        site.hears(&format!("{player} turned down, still 0.8 to itself"))?;
    }
    println!("ok: its volume is set, in a frame from another site too");

    page.navigate(site.address("/third").parse().map_err(text)?)
        .map_err(text)?;
    site.hears_again("third page", 2)?;
    page.navigate(nowhere()?).map_err(text)?;
    std::thread::sleep(Duration::from_secs(3));
    click_at(&page, 0.5, 0.5)?;
    site.hears("third page clicked")?;
    println!("ok: sent somewhere that doesn't load, it stays as it was");
    let troubles: Vec<Trouble> = wrong.try_iter().collect();
    // A Mac doesn't say; the server tries an address first (canReachSite.ts).
    if troubles.contains(&Trouble::Gone)
        || !(troubles == [Trouble::NotLoaded] || cfg!(target_os = "macos"))
    {
        return Err(format!("it told of {troubles:?}"));
    }

    for (what, path) in [
        ("a redirect", "name-leads-here"),
        ("what it loads", "asks-here"),
    ] {
        page.navigate(site.address(&format!("/{path}")).parse().map_err(text)?)
            .map_err(text)?;
        site.hears(&format!("asked {path}"))?;
        std::thread::sleep(Duration::from_secs(2));
        site.lets_nothing_in()?;
        println!("ok: {what} can't reach this computer by a name either");
    }
    Ok(())
}

/// An address of this computer where nothing answers.
fn nowhere() -> Result<Url, String> {
    let closed = std::net::TcpListener::bind(("127.0.0.1", 0)).map_err(text)?;
    let port = closed.local_addr().map_err(text)?.port();
    format!("http://127.0.0.1:{port}/").parse().map_err(text)
}

/// A window with the app's page in it, as the app opens its projectors.
fn open_window(
    app: &AppHandle,
    site: &Site,
    label: &str,
    height: f64,
    visible: bool,
) -> Result<WebviewWindow, String> {
    let page = WebviewUrl::External(site.address("/app").parse().map_err(text)?);
    let window = WebviewWindowBuilder::new(app, label, page)
        .incognito(true)
        .inner_size(SIZE.width, height)
        .position(place_of_windows(), place_of_windows())
        .decorations(false)
        .focused(false)
        .skip_taskbar(true)
        .visible(visible)
        .build()
        .map_err(text)?;
    #[cfg(target_os = "linux")]
    page_overlay::hold_app_page(&window).map_err(text)?;
    Ok(window)
}

/// Under the app's page of its window, as src/web_page/place.rs adds it, and
/// through the proxy, as open_page.rs has it, but for the check's own site.
fn add_covered(window: &WebviewWindow, site: &Site) -> Result<Webview, String> {
    let url: Url = site.address("/").parse().map_err(text)?;
    let page = page_view("web-page-check", url).on_navigation(site.guard());
    #[cfg(not(target_os = "macos"))]
    let page = page.incognito(true);
    // Its browser starts with other arguments than the window's.
    #[cfg(windows)]
    let page = {
        let folder = window.path().app_local_data_dir().map_err(text)?;
        page.data_directory(folder.join("web-pages"))
    };
    let proxy = page_proxy::start(site.web()).map_err(text)?;
    let page = system::through_proxy(window.app_handle(), page, proxy, &[])?;
    layers::add_covered(&window.as_ref().window(), page, SCREEN)
}

/// As the app does when a projector window opens or closes: on the main thread.
fn move_to(page: &Webview, window: &WebviewWindow) -> Result<(), String> {
    move_then(page, window, |_| Ok(()))
}

/// With something done to the page in the same turn of the main loop.
fn move_then(
    page: &Webview,
    window: &WebviewWindow,
    then: impl FnOnce(&Webview) -> tauri::Result<()> + Send + 'static,
) -> Result<(), String> {
    let (sender, moved) = mpsc::channel();
    let (page, to) = (page.clone(), window.as_ref().window());
    window
        .run_on_main_thread(move || {
            let done = layers::move_covered(&page, &to, &WHOLE, || true).and_then(|()| then(&page));
            let _ = sender.send(done);
        })
        .map_err(text)?;
    moved
        .recv_timeout(Duration::from_secs(10))
        .map_err(text)?
        .map_err(text)
}

fn click_at(page: &Webview, x: f64, y: f64) -> Result<(), String> {
    let clicks = 1;
    send(page, Input::Down { x, y, clicks })?;
    send(page, Input::Up { x, y, clicks })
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

/// Has the page draw itself anew so many times, then say so.
#[cfg(target_os = "linux")]
fn draws(page: &Webview, times: u32) -> Result<(), String> {
    page.eval(format!(
        "(function draw(left) {{
            document.body.style.background = left % 2 ? '#f0b010' : '#e8a818'
            left ? requestAnimationFrame(() => draw(left - 1)) : say('drew anew')
        }})({times})"
    ))
    .map_err(text)
}

/// Nothing of the page is seen when it draws under the app's page, which it goes
/// on doing there (a clock, a video).
#[cfg(target_os = "linux")]
fn draws_unseen(
    page: &Webview,
    site: &Site,
    window: &WebviewWindow,
    times: usize,
) -> Result<(), String> {
    draws(page, 5)?;
    site.hears_again("drew anew", times)?;
    on_window::waits_for(window, false)
}

/// The colour of a picture's pixel, across and down.
fn colour_at(picture: &Taken, (x, y): (usize, usize)) -> [u8; 3] {
    let Pixels::Cpu {
        data,
        stride,
        format,
    } = &picture.pixels;
    let at = y * stride + x * 4;
    match format {
        PixelFormat::Rgba => [data[at], data[at + 1], data[at + 2]],
        PixelFormat::Bgra => [data[at + 2], data[at + 1], data[at]],
    }
}

/// The page's picture has its green button in the top left quarter. The first
/// pictures of a page just painted may still be empty.
fn shows_green(page: &Webview) -> Result<(), String> {
    let mut seen = String::from("nothing");
    for _ in 0..40 {
        let (sender, taken) = mpsc::channel();
        system::take_picture(page, 480, false, move |picture| {
            let _ = sender.send(picture);
        })
        .map_err(text)?;
        if let Ok(Some(picture)) = taken.recv_timeout(Duration::from_secs(5)) {
            let at = (picture.width as usize / 8, picture.height as usize / 8);
            let [red, green, blue] = colour_at(&picture, at);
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
