//! A section of the page alone on the screens: sharp, where it was chosen, and
//! never a line of what is beside it, not while it changes either.

use crate::site::Site;
use crate::web_page::cut_out::cut_out;
use crate::web_page::section::{Section, View};
use crate::web_page::{layers, system};
use crate::{click_at, colour_at, on_window, shows_green, text, SIZE};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{mpsc, Arc};
use std::time::{Duration, Instant};
use tauri::{Webview, WebviewWindow};

/// Both on the page's green button, beside its name: a fifth of the page, as
/// small as one can be, and one wider than the window is.
const SMALL: Section = Section {
    x: 0.02,
    y: 0.02,
    width: 0.2,
    height: 0.2,
};
const WIDE: Section = Section {
    x: 0.03,
    y: 0.3,
    width: 0.4,
    height: 0.15,
};

/// Where the button, the field and the page's ground meet, in its middle.
const CORNER: Section = Section {
    x: 0.4,
    y: 0.4,
    width: 0.2,
    height: 0.2,
};

/// The page draws nothing for 12 s from its next change of size on: longer than
/// a whole page is waited for (src/web_page/layers.rs).
const GETS_STUCK: &str = "addEventListener('resize', () => {
  const since = performance.now()
  while (performance.now() - since < 12000);
  say('was stuck')
}, { once: true }), say('gets stuck')";

/// From here on the page is busy with each change of its size for a while: a quick
/// change after it always comes in the middle of it.
const IS_SLOW: &str = "addEventListener('resize', () => {
  const since = performance.now()
  while (performance.now() - since < 300);
}), say('is slow')";

/// How the page is shown, as the app keeps it (src/web_page/open_page.rs).
struct Shown {
    view: View,
    changes: Arc<AtomicUsize>,
}

impl Shown {
    fn change(&mut self, page: &Webview, change: impl FnOnce(&mut View)) -> Result<(), String> {
        let before = self.view;
        change(&mut self.view);
        let number = self.changes.fetch_add(1, Ordering::SeqCst) + 1;
        let changes = self.changes.clone();
        let is_last = move || changes.load(Ordering::SeqCst) == number;
        layers::change(page, &before, &self.view, is_last).map_err(text)
    }
}

/// The part of the window a section takes of it, across and down.
fn part_of(section: Section, window: &WebviewWindow) -> Result<(f64, f64), String> {
    let scale = window.scale_factor().map_err(text)?;
    let size = window.inner_size().map_err(text)?.to_logical::<f64>(scale);
    let larger = (1.0 / section.width).min(1.0 / section.height).min(5.0);
    Ok((
        section.width * larger * SIZE.width / size.width,
        section.height * larger * SIZE.height / size.height,
    ))
}

/// How long the preview's pictures take, which are no larger for a section.
fn time_of_picture(page: &Webview) -> Result<String, String> {
    const TIMES: u32 = 5;
    let started = Instant::now();
    let mut wide = 0;
    for _ in 0..TIMES {
        let (sender, taken) = mpsc::channel();
        system::take_picture(page, SIZE.width as u32, false, move |picture| {
            let _ = sender.send(picture);
        })
        .map_err(text)?;
        let picture = taken.recv_timeout(Duration::from_secs(10)).map_err(text)?;
        wide = picture.ok_or("no picture")?.width;
    }
    let each = started.elapsed() / TIMES;
    Ok(format!("{} ms, {wide} pixels wide", each.as_millis()))
}

/// The picture sent to the other screens holds the section, and nothing beside it.
fn pictures_only(page: &Webview, section: Section) -> Result<(), String> {
    let (sender, taken) = mpsc::channel();
    // As wide as the app asks for at most (web_page/picture.rs).
    system::take_picture(page, 4800, true, move |picture| {
        let _ = sender.send(picture);
    })
    .map_err(text)?;
    let whole = taken.recv_timeout(Duration::from_secs(10));
    let whole = whole.map_err(text)?.ok_or("no picture of the page")?;
    let part = cut_out(&whole, section).ok_or("no picture of the section")?;
    let shape = f64::from(part.width) / f64::from(whole.width);
    if (shape - section.width).abs() > 0.01 {
        return Err(format!("{} of {} pixels wide", part.width, whole.width));
    }
    for y in 0..part.height as usize {
        for x in 0..part.width as usize {
            let seen = colour_at(&part, (x, y));
            if !on_window::is_green(seen) {
                return Err(format!("{seen:?} at {x},{y} of the section's picture"));
            }
        }
    }
    Ok(())
}

/// Waits until only `section` is seen; nothing of the page beside it may be, at
/// any time. Says how long it took.
fn sees_only(window: &WebviewWindow, section: Section) -> Result<String, String> {
    let started = Instant::now();
    let (across, down) = part_of(section, window)?;
    let mut held = 0;
    let mut seen = String::from("nothing");
    let until = Instant::now() + Duration::from_secs(20);
    while Instant::now() < until {
        let looks = on_window::parts_of(window)?;
        if looks.beside > 0.0 {
            return Err(format!("what is beside the section is seen: {looks:?}"));
        }
        let is_right = (looks.green - across * down).abs() < 0.02;
        held = if is_right { held + 1 } else { 0 };
        if held == 4 {
            return Ok(format!(" (after {} ms)", started.elapsed().as_millis()));
        }
        seen = format!("{looks:?}, not {across:.2} by {down:.2}");
        std::thread::sleep(Duration::from_millis(5));
    }
    Err(format!("the section is not alone in its window: {seen}"))
}

/// Waits until the button fills the section's first quarter, and the page the
/// rest: a page that lies elsewhere than it was asked to shows more or less of it.
fn sees_corner(window: &WebviewWindow) -> Result<String, String> {
    let (across, down) = part_of(CORNER, window)?;
    let all = across * down;
    let until = Instant::now() + Duration::from_secs(20);
    loop {
        let looks = on_window::parts_of(window)?;
        let is_there = |seen: f64, part: f64| (seen - part * all).abs() < 0.01;
        if is_there(looks.green, 0.25) && is_there(looks.beside, 0.75) {
            return Ok(String::new());
        }
        if Instant::now() > until {
            return Err(format!("{looks:?}, not a quarter and the rest of {all:.2}"));
        }
        std::thread::sleep(Duration::from_millis(50));
    }
}

/// What went wrong, step by step: the ones after it say more of the cause.
#[derive(Default)]
struct Steps(Vec<String>);

impl Steps {
    fn note(&mut self, step: &str, went: Result<String, String>) {
        match went {
            Ok(more) => println!("ok: {step}{more}"),
            Err(why) => {
                println!("not ok: {step}: {why}");
                self.0.push(format!("{step}: {why}"));
            }
        }
    }
}

fn quietly((): ()) -> String {
    String::new()
}

/// `window` holds the page, seen in it whole.
pub fn check(page: &Webview, window: &WebviewWindow, site: &Site) -> Result<(), String> {
    let mut shown = Shown {
        view: View {
            place: SIZE,
            zoom: 1.0,
            section: None,
        },
        changes: Arc::default(),
    };
    layers::cover(page)?;
    println!("a picture for the preview: {}", time_of_picture(page)?);
    let laid_out = site.count("laid out");
    page.eval("scrollTo(0, 4400), say(`at ${Math.round(scrollY)}`)")
        .map_err(text)?;
    site.hears("at 4400")?;

    let mut steps = Steps::default();
    // Chosen while only the operator sees the page.
    shown.change(page, |view| view.section = Some(SMALL))?;
    steps.note(
        "the operator's picture stays the whole page's",
        shows_green(page).map(quietly),
    );
    steps.note(
        "the other screens' picture is the section's alone",
        pictures_only(page, SMALL).map(quietly),
    );
    match time_of_picture(page) {
        Ok(time) => println!("a picture of it for the preview: {time}"),
        Err(why) => println!("no picture of it for the preview: {why}"),
    }
    system::uncover(page).map_err(text)?;
    if on_window::can_look() {
        steps.note(
            "the screens show the section alone",
            sees_only(window, SMALL),
        );
    }
    let clicks = site.count("click true 1");
    click_at(page, 0.25, 0.25)?;
    steps.note(
        "a click lands where it was made",
        site.hears_again("click true 1", clicks + 1).map(quietly),
    );

    shown.change(page, |view| view.section = Some(WIDE))?;
    if on_window::can_look() {
        steps.note("it changes on the screens", sees_only(window, WIDE));
        shown.change(page, |view| view.section = Some(CORNER))?;
        steps.note("it is the part that was chosen", sees_corner(window));
    }
    // Never narrower, which many a site draws as for a phone, nor lower. On Linux
    // a smaller enlargement may leave it larger for a moment, unseen (linux.rs).
    let is_as_it_was = |size: &String, may_be_larger: bool| {
        let mut sides = size.split([' ', 'x']).filter_map(|side| side.parse().ok());
        let mut is_kept = |was: f64| {
            sides
                .next()
                .is_some_and(|is: f64| (is - was).abs() <= 1.0 || (may_be_larger && is > was))
        };
        is_kept(SIZE.width) && is_kept(SIZE.height)
    };
    let sizes = site.said_after("laid out").split_off(laid_out);
    let is_laid_out_anew = !sizes
        .iter()
        .all(|size| is_as_it_was(size, cfg!(target_os = "linux")));
    steps.note(
        "the page is laid out as it was",
        if is_laid_out_anew {
            Err(format!("{sizes:?}"))
        } else {
            stands_where_it_was(page, site).map(quietly)
        },
    );

    if on_window::can_look() {
        // One change after the other, faster than the page draws; then so that each
        // comes while the page is busy with the one before, its size held back.
        for is_slow in [false, true] {
            if is_slow {
                page.eval(IS_SLOW).map_err(text)?;
                site.hears("is slow")?;
            }
            for _ in 0..3 {
                shown.change(page, |view| view.section = Some(SMALL))?;
                shown.change(page, |view| view.section = Some(WIDE))?;
            }
            let how = if is_slow { ", on a slow page" } else { "" };
            steps.note(
                &format!("many changes at once{how}, and nothing beside it is seen"),
                sees_only(window, WIDE),
            );
            let last = site.said_after("laid out").pop().unwrap_or_default();
            steps.note(
                &format!("many changes at once{how}, and the page is as it was after them"),
                if is_as_it_was(&last, false) {
                    stands_where_it_was(page, site).map(quietly)
                } else {
                    Err(last)
                },
            );
        }
    }

    shown.change(page, |view| view.section = None)?;
    if on_window::can_look() {
        steps.note(
            "the whole page comes back",
            on_window::waits_for_beside(window).map(quietly),
        );
    }
    steps.note(
        "its picture is the whole page's still",
        shows_green(page).map(quietly),
    );
    steps.note(
        "it is scrolled as far down as it was",
        stands_where_it_was(page, site).map(quietly),
    );

    if on_window::can_look() {
        layers::cover(page)?;
        page.eval(GETS_STUCK).map_err(text)?;
        site.hears("gets stuck")?;
        shown.change(page, |view| view.section = Some(SMALL))?;
        system::uncover(page).map_err(text)?;
        steps.note(
            "a page that is stuck stays dark until its section is drawn",
            sees_only(window, SMALL),
        );
        site.hears("was stuck")?;
        shown.change(page, |view| view.section = None)?;
        on_window::waits_for_beside(window)?;
    }
    if steps.0.is_empty() {
        Ok(())
    } else {
        Err(steps.0.join("; "))
    }
}

/// Scrolled as far down as it was before its first section.
fn stands_where_it_was(page: &Webview, site: &Site) -> Result<(), String> {
    let times = site.count("at 4400");
    page.eval("say(`at ${Math.round(scrollY / 2) * 2}`)")
        .map_err(text)?;
    site.hears_again("at 4400", times + 1)
}
