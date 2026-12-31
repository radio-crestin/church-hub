//! The open web pages, and what the sidecar asks of them.

use super::blocked_address::is_blocked;
use super::harden::page_view;
use super::messages::{Command, Report, Trouble};
use super::page_proxy::{self, PageProxy};
use super::page_volume::set_volume;
use super::picture::Picture;
use super::section::View;
use super::{input, label, place, system};
use crate::domain::AppState;
use crate::webview::CHROME_USER_AGENT;
use parking_lot::Mutex;
use std::collections::HashMap;
use std::sync::mpsc::Sender;
use tauri::webview::{NewWindowResponse, PageLoadEvent, WebviewBuilder};
use tauri::{AppHandle, Manager, Url, Webview};

/// An open page: its picture's streams, how it is shown, the windows it may lie
/// in, and how loud it plays (percent).
struct OpenPage {
    picture: Picture,
    view: View,
    windows: Vec<String>,
    volume: f64,
}

#[derive(Default)]
pub struct WebPages {
    open: Mutex<HashMap<String, OpenPage>>,
    /// Where reports go while the sidecar is linked.
    reports: Mutex<Option<Sender<Report>>>,
    /// What every page goes through, from the first one on.
    proxy: Mutex<Option<PageProxy>>,
}

impl WebPages {
    pub fn report_to(&self, sender: Option<Sender<Report>>) {
        *self.reports.lock() = sender;
    }

    pub fn report(&self, report: Report) {
        if let Some(sender) = self.reports.lock().as_ref() {
            let _ = sender.send(report);
        }
    }

    pub fn any_open(&self) -> bool {
        !self.open.lock().is_empty()
    }

    fn proxy(&self) -> Result<PageProxy, String> {
        let mut proxy = self.proxy.lock();
        if let Some(proxy) = proxy.as_ref() {
            return Ok(proxy.clone());
        }
        let started = page_proxy::start(Vec::new()).map_err(text)?;
        Ok(proxy.insert(started).clone())
    }

    /// As the operator set it, for a page that goes elsewhere.
    fn volume_of(&self, page: &str) -> Option<f64> {
        self.open.lock().get(page).map(|page| page.volume)
    }

    /// How a page is to be shown.
    pub fn view(&self, page: &str) -> Option<View> {
        self.open.lock().get(page).map(|page| page.view)
    }

    /// Changes how a page is to be shown; answers how it was, and is now.
    pub fn change_view(&self, page: &str, change: impl FnOnce(&mut View)) -> Option<(View, View)> {
        let mut open = self.open.lock();
        let page = open.get_mut(page)?;
        let before = page.view;
        change(&mut page.view);
        page.picture.show_section(page.view.section);
        Some((before, page.view))
    }

    /// The open pages that may lie in the window `window`.
    pub fn for_window(&self, window: &str) -> Vec<String> {
        let open = self.open.lock();
        open.iter()
            .filter(|(_, page)| page.windows.iter().any(|name| name == window))
            .map(|(id, _)| id.clone())
            .collect()
    }
}

/// Does what the sidecar asks. Runs on the link's thread.
pub fn run(app: &AppHandle, command: Command) -> Result<(), String> {
    let find = |page: &str| {
        app.get_webview(&label(page))
            .ok_or_else(|| format!("web page {page} is not open"))
    };
    match command {
        Command::Open { .. } => open(app, command),
        Command::Close { page } => {
            close(app, &page);
            Ok(())
        }
        Command::Back { page } => find(&page)?.eval("history.back()").map_err(text),
        Command::Reload { page } => find(&page)?.reload().map_err(text),
        Command::Navigate { page, url } => {
            let url: Url = url.parse().map_err(text)?;
            find(&page)?.navigate(url).map_err(text)
        }
        Command::Zoom { page, percent } => {
            place::change(&find(&page)?, &page, |view| view.zoom = percent / 100.0)
        }
        Command::Section { page, section } => {
            place::change(&find(&page)?, &page, |view| view.section = section)
        }
        Command::Sound { page, on } => system::set_sound(&find(&page)?, on).map_err(text),
        Command::Volume { page, percent } => {
            if let Some(open) = app.state::<WebPages>().open.lock().get_mut(&page) {
                open.volume = percent;
            }
            set_volume(&find(&page)?, percent).map_err(text)
        }
        Command::Input { page, input } => input::send(&find(&page)?, input),
    }
}

fn text(error: impl std::fmt::Display) -> String {
    error.to_string()
}

fn open(app: &AppHandle, command: Command) -> Result<(), String> {
    let Command::Open {
        page,
        url,
        token,
        windows,
        width,
        height,
        own_hosts,
    } = command
    else {
        return Err("not an open command".into());
    };
    let url: Url = url.parse().map_err(text)?;
    if is_blocked(&url, &own_hosts) {
        return Err(format!("web page {page} is this computer's own"));
    }
    #[cfg(windows)]
    let frame_hosts = own_hosts.clone();
    let (webview, place) = place::add_covered(
        app,
        builder(app, &page, url, own_hosts)?,
        &windows,
        (width, height),
    )?;
    #[cfg(windows)]
    system::guard_frames(&webview, move |url| !is_blocked(url, &frame_hosts)).map_err(text)?;
    system::harden(&webview, {
        let (app, page) = (app.clone(), page.clone());
        move |trouble| report_trouble(&app, &page, trouble)
    })
    .map_err(text)?;
    let port = app.state::<AppState>().server_port;
    let picture = Picture::start(webview, port, &page, token)?;
    let pages = app.state::<WebPages>();
    pages.open.lock().insert(
        page,
        OpenPage {
            picture,
            view: View {
                place,
                zoom: 1.0,
                section: None,
            },
            windows: windows.clone(),
            volume: 100.0,
        },
    );
    place::join_projector(app, &windows);
    Ok(())
}

/// The page's web view: a browser of its own, with nothing of the app in it.
fn builder(
    app: &AppHandle,
    page: &str,
    url: Url,
    own_hosts: Vec<String>,
) -> Result<WebviewBuilder<tauri::Wry>, String> {
    let popup_app = app.clone();
    let popup_label = label(page);
    let popup_hosts = own_hosts.clone();
    let proxy_hosts = own_hosts.clone();
    let title_page = page.to_owned();
    let load_page = page.to_owned();
    let builder = page_view(&label(page), url)
        .user_agent(CHROME_USER_AGENT)
        .on_navigation(move |url| {
            let allowed = !is_blocked(url, &own_hosts);
            if !allowed {
                println!("[web-page] kept from {}", url.host_str().unwrap_or("?"));
            }
            allowed
        })
        // A new tab opens in the page's place: no window comes up by itself.
        .on_new_window(move |url, _| {
            if !is_blocked(&url, &popup_hosts) {
                let (app, label) = (popup_app.clone(), popup_label.clone());
                tauri::async_runtime::spawn(async move {
                    if let Some(webview) = app.get_webview(&label) {
                        let _ = webview.navigate(url);
                    }
                });
            }
            NewWindowResponse::Deny
        })
        .on_document_title_changed(move |webview, title| {
            report_place(&webview, &title_page, Some(title), false);
        })
        .on_page_load(move |webview, load| {
            let loaded = load.event() == PageLoadEvent::Finished;
            // Before it is heard, and again once all of it is there.
            if let Some(volume) = webview.state::<WebPages>().volume_of(&load_page) {
                let _ = set_volume(&webview, volume);
            }
            report_place(&webview, &load_page, None, loaded);
        });
    let proxy = app.state::<WebPages>().proxy()?;
    // A browser profile the web pages share, apart from the app's own (which
    // holds the operator's sign-in): a site one signs in to stays signed in. On
    // a Mac it is a data store, set with the proxy.
    #[cfg(not(target_os = "macos"))]
    let builder = {
        let folder = app.path().app_local_data_dir().map_err(text)?;
        builder.data_directory(folder.join("web-pages"))
    };
    system::through_proxy(app, builder, proxy, &proxy_hosts)
}

/// Says where the page is now. The title is only told when it changed.
fn report_place(webview: &Webview, page: &str, title: Option<String>, loaded: bool) {
    let app = webview.app_handle().clone();
    let url = webview.url().ok().map(|url| url.to_string());
    let page = page.to_owned();
    let _ = system::can_go_back(webview, move |can_go_back| {
        app.state::<WebPages>().report(Report {
            page,
            url,
            title: title.filter(|title| !title.trim().is_empty()),
            can_go_back: Some(can_go_back),
            loaded,
            ..Report::default()
        });
    });
}

fn report_trouble(app: &AppHandle, page: &str, trouble: Trouble) {
    app.state::<WebPages>().report(Report {
        page: page.to_owned(),
        not_loaded: trouble == Trouble::NotLoaded,
        gone: trouble == Trouble::Gone,
        ..Report::default()
    });
}

/// WebKit tells the app alone that a web view's process ended.
#[cfg(target_os = "macos")]
pub fn process_ended(webview: &Webview) {
    if let Some(page) = webview.label().strip_prefix(super::LABEL_PREFIX) {
        report_trouble(webview.app_handle(), page, Trouble::Gone);
    }
}

fn close(app: &AppHandle, page: &str) {
    if let Some(open) = app.state::<WebPages>().open.lock().remove(page) {
        open.picture.stop();
    }
    if let Some(webview) = app.get_webview(&label(page)) {
        if let Err(e) = webview.close() {
            println!("[web-page] {page} did not close: {e}");
        }
    }
}

/// The sidecar is gone, and what it knew of the pages with it.
pub fn close_all(app: &AppHandle) {
    let pages: Vec<String> = app
        .state::<WebPages>()
        .open
        .lock()
        .keys()
        .cloned()
        .collect();
    for page in pages {
        close(app, &page);
    }
}
