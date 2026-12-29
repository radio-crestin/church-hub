//! TEMPORARY (T-436): which way of stopping a page's request to this computer
//! stops it, against each way a page can lead here.

use crate::web_page::{harden::page_view, layers};
use crate::{open_window, text, Site, SCREEN};
use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::OnceLock;
use std::time::{Duration, Instant};
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, Url};

static START: OnceLock<Instant> = OnceLock::new();
fn log(what: &str) {
    println!("{:>6} {what}", START.get_or_init(Instant::now).elapsed().as_millis());
}

fn is_here(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https")
        && !matches!(url.host_str(), Some("127.0.0.1" | "127.0.0.2"))
}

/// Every way at once; `here` is a prefix of this computer's, `out`/`far` are not.
fn ways(port: u16, tag: &str) -> String {
    let here = format!("http://localhost:{port}/HERE/{tag}");
    let number = format!("http://127.0.0.3:{port}/HERE/{tag}");
    let out = format!("http://127.0.0.1:{port}");
    let far = format!("http://127.0.0.2:{port}");
    format!(
        r##"<!doctype html><title>{tag}</title>
<link rel="prefetch" href="{here}/prefetch-link">
<link rel="preconnect" href="http://localhost:{port}">
<script type="speculationrules">{{"prefetch":[{{"source":"list","urls":["{here}/speculation-prefetch"],"eagerness":"immediate"}}],"prerender":[{{"source":"list","urls":["{here}/speculation-prerender"],"eagerness":"immediate"}}]}}</script>
<iframe src="{here}/html"></iframe>
<iframe src="{number}/number"></iframe>
<iframe id="later"></iframe>
<iframe id="inside" src="about:blank"></iframe>
<iframe name="named" src="about:blank"></iframe>
<iframe src="{out}/outer/{tag}/nested"></iframe>
<iframe src="{far}/outer/{tag}/nested-far"></iframe>
<iframe src="{far}/outer2/{tag}/nested-twice"></iframe>
<iframe src="{out}/to/{tag}/redirect"></iframe>
<iframe src="{far}/to/{tag}/redirect-far"></iframe>
<iframe src="{far}/toto/{tag}/redirect-twice"></iframe>
<iframe src="{far}/refresh/{tag}/refresh"></iframe>
<iframe src="{far}/script/{tag}/script-moves"></iframe>
<iframe srcdoc='<iframe src="{here}/srcdoc"></iframe>'></iframe>
<iframe src='data:text/html,<iframe src="{here}/data"></iframe>'></iframe>
<object data="{here}/object" type="text/html" width=50 height=50></object>
<embed src="{here}/embed" type="text/html" width=50 height=50>
<img src="{here}/image">
<form id="get" action="{here}/form-get" target="named"></form>
<form id="post" action="{here}/form-post" method="post" target="later2"></form>
<iframe name="later2" src="about:blank"></iframe>
<script>
  const made = document.createElement('iframe')
  made.src = '{here}/script'
  document.body.append(made)
  later.src = '{here}/src-changed'
  inside.contentWindow.location.href = '{here}/location-changed'
  const blob = URL.createObjectURL(new Blob(['<iframe src="{here}/blob"></iframe>'], {{ type: 'text/html' }}))
  const blobbed = document.createElement('iframe')
  blobbed.src = blob
  document.body.append(blobbed)
  document.getElementById('get').submit()
  document.getElementById('post').submit()
  fetch('{here}/fetch', {{ mode: 'no-cors' }}).catch(() => 0)
  try {{ new WebSocket('ws://localhost:{port}/HERE/{tag}/socket') }} catch (e) {{}}
  onload = () => fetch('/LOADED/{tag}')
</script>"##
    )
}

fn answer(stream: TcpStream, port: u16) -> std::io::Result<()> {
    let to = stream.local_addr()?.ip();
    let mut reader = BufReader::new(stream);
    let mut request = String::new();
    reader.read_line(&mut request)?;
    loop {
        let mut header = String::new();
        reader.read_line(&mut header)?;
        if header.trim().is_empty() {
            break;
        }
    }
    let path = request.split(' ').nth(1).unwrap_or("").to_owned();
    if path.contains("/HERE/") {
        log(&format!("ARRIVED {path} at {to}"));
    } else {
        log(&format!("  served {path} at {to}"));
    }
    let parts: Vec<&str> = path.split('/').collect();
    let (tag, way) = (parts.get(2).unwrap_or(&""), parts.get(3).unwrap_or(&""));
    let here = format!("http://localhost:{port}/HERE/{tag}/{way}");
    let mut location = String::new();
    let page = match parts.get(1) {
        Some(&"ways") => ways(port, tag),
        Some(&"outer") => format!("<iframe src='{here}'></iframe>"),
        Some(&"outer2") => {
            format!("<iframe src='http://127.0.0.1:{port}/outer/{tag}/{way}'></iframe>")
        }
        Some(&"to") => {
            location = here;
            String::new()
        }
        Some(&"toto") => {
            location = format!("http://127.0.0.1:{port}/to/{tag}/{way}");
            String::new()
        }
        Some(&"refresh") => format!("<meta http-equiv=refresh content='0;url={here}'>"),
        Some(&"script") => format!("<script>location.href='{here}'</script>"),
        _ => "<p>page</p>".into(),
    };
    let head = if location.is_empty() {
        "200 OK\r\n".into()
    } else {
        format!("302 Found\r\nLocation: {location}\r\n")
    };
    write!(
        reader.get_mut(),
        "HTTP/1.1 {head}Content-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{page}",
        page.len()
    )
}

#[cfg(windows)]
mod guards {
    use super::{is_here, log};
    use serde_json::json;
    use tauri::Webview;
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    use webview2_com::*;
    use windows::core::{Interface, HSTRING, PWSTR};

    fn on(page: &Webview, act: impl FnOnce(ICoreWebView2) -> windows::core::Result<()> + Send + 'static) {
        page.with_webview(move |page| unsafe {
            if let Err(e) = page.controller().CoreWebView2().and_then(act) {
                log(&format!("GUARD FAILED {e}"));
            }
        })
        .unwrap();
    }
    fn blocked(address: PWSTR, event: &str, more: String) -> bool {
        let address = take_pwstr(address);
        let here = address.parse().is_ok_and(|url| is_here(&url));
        if here || event == "requested" {
            log(&format!("  {event} {address} {more}"));
        }
        here
    }

    pub fn cancel(page: &Webview) {
        on(page, |page| unsafe {
            let mut token = 0;
            page.add_FrameNavigationStarting(
                &NavigationStartingEventHandler::create(Box::new(|_, frame| {
                    let frame = frame.unwrap();
                    let mut address = PWSTR::null();
                    frame.Uri(&mut address)?;
                    let mut again = windows::core::BOOL::default();
                    frame.IsRedirected(&mut again)?;
                    if blocked(address, "frame starts", format!("redirected {}", again.as_bool())) {
                        frame.SetCancel(true)?;
                    }
                    Ok(())
                })),
                &mut token,
            )
        });
    }

    /// The browser asks before each request; an answer made here is the end of it.
    pub fn answer(page: &Webview, documents_only: bool) {
        on(page, move |page| unsafe {
            let mut token = 0;
            let environment = page.cast::<ICoreWebView2_2>()?.Environment()?;
            page.cast::<ICoreWebView2_22>()?
                .AddWebResourceRequestedFilterWithRequestSourceKinds(
                    &HSTRING::from("*"),
                    if documents_only {
                        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_DOCUMENT
                    } else {
                        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL
                    },
                    COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS_ALL,
                )?;
            page.add_WebResourceRequested(
                &WebResourceRequestedEventHandler::create(Box::new(move |_, asked| {
                    let asked = asked.unwrap();
                    let mut address = PWSTR::null();
                    asked.Request()?.Uri(&mut address)?;
                    let mut context = COREWEBVIEW2_WEB_RESOURCE_CONTEXT::default();
                    asked.ResourceContext(&mut context)?;
                    if blocked(address, "requested", format!("context {}", context.0)) {
                        let no = environment.CreateWebResourceResponse(
                            None,
                            403,
                            &HSTRING::from("Blocked"),
                            &HSTRING::new(),
                        )?;
                        asked.SetResponse(&no)?;
                    }
                    Ok(())
                })),
                &mut token,
            )
        });
    }

    fn call(page: &ICoreWebView2, method: &str, params: serde_json::Value) -> windows::core::Result<()> {
        let method_name = method.to_owned();
        let done = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |result, said| {
            if result.is_err() {
                log(&format!("  {method_name}: {result:?} {said}"));
            }
            Ok(())
        }));
        unsafe {
            page.CallDevToolsProtocolMethod(&HSTRING::from(method), &HSTRING::from(params.to_string()), &done)
        }
    }

    pub fn devtools(page: &Webview) {
        on(page, |page| unsafe {
            let mut token = 0;
            page.GetDevToolsProtocolEventReceiver(&HSTRING::from("Fetch.requestPaused"))?
                .add_DevToolsProtocolEventReceived(
                    &DevToolsProtocolEventReceivedEventHandler::create(Box::new(|page, asked| {
                        let mut said = PWSTR::null();
                        asked.unwrap().ParameterObjectAsJson(&mut said)?;
                        let said: serde_json::Value = serde_json::from_str(&take_pwstr(said)).unwrap();
                        let address = said["request"]["url"].as_str().unwrap_or("");
                        log(&format!("  paused {address}"));
                        let here = address.parse().is_ok_and(|url| is_here(&url));
                        let id = &said["requestId"];
                        if here {
                            call(&page.unwrap(), "Fetch.failRequest", json!({"requestId": id, "errorReason": "AccessDenied"}))
                        } else {
                            call(&page.unwrap(), "Fetch.continueRequest", json!({"requestId": id}))
                        }
                    })),
                    &mut token,
                )?;
            call(&page, "Fetch.enable", json!({"patterns": [{"urlPattern": "*", "requestStage": "Request"}]}))
        });
    }

    pub fn version(page: &Webview) {
        on(page, |page| unsafe {
            let environment = page.cast::<ICoreWebView2_2>()?.Environment()?;
            let mut version = PWSTR::null();
            environment.BrowserVersionString(&mut version)?;
            log(&format!("WebView2 {}", take_pwstr(version)));
            Ok(())
        });
    }
}

pub fn run(app: &AppHandle) -> Result<(), String> {
    let first = TcpListener::bind(("127.0.0.1", 0)).map_err(text)?;
    let port = first.local_addr().map_err(text)?.port();
    let mut listeners = vec![first];
    for host in ["127.0.0.2", "127.0.0.3", "::1"] {
        match TcpListener::bind((host, port)) {
            Ok(listener) => listeners.push(listener),
            Err(e) => log(&format!("no {host}: {e}")),
        }
    }
    for listener in listeners {
        std::thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                std::thread::spawn(move || answer(stream, port));
            }
        });
    }
    let site = Site::open();
    let window = open_window(app, &site, "trial", 540.0)?;
    let guards: &[&str] = if cfg!(windows) {
        &["none", "cancel", "answer-documents", "answer-all", "resolver", "devtools"]
    } else {
        &["app"]
    };
    for guard in guards {
        for late in [true, false] {
            let tag = format!("{guard}{}", if late { "" } else { "-early" });
            log(&format!("=== {tag}"));
            let start = if late { format!("ways/{tag}-first") } else { "blank".into() };
            let url: Url = format!("http://127.0.0.1:{port}/{start}").parse().map_err(text)?;
            let to = app.clone();
            let label = tag.clone();
            #[allow(unused_mut)]
            let mut page = page_view(&tag, url)
                .on_navigation(|url| {
                    let here = is_here(url);
                    if here {
                        log(&format!("  page starts {url}"));
                    }
                    !here
                })
                .on_new_window(move |url, _| {
                    log(&format!("  new window {url}"));
                    if !is_here(&url) {
                        let _ = to.get_webview(&label).unwrap().navigate(url);
                    }
                    NewWindowResponse::Deny
                });
            #[cfg(target_os = "macos")]
            {
                page = crate::system::profile(page);
            }
            #[cfg(not(target_os = "macos"))]
            {
                page = page.data_directory(std::env::temp_dir().join(format!("trial-{port}-{tag}")));
            }
            #[cfg(windows)]
            if *guard == "resolver" {
                page = page.additional_browser_args("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required --host-resolver-rules=\"MAP localhost ~NOTFOUND,MAP 127.0.0.3 ~NOTFOUND\"");
            }
            let page = layers::add_covered(&window.as_ref().window(), page, SCREEN)?;
            #[cfg(windows)]
            {
                guards::version(&page);
                match *guard {
                    "cancel" | "resolver" => guards::cancel(&page),
                    "answer-documents" => guards::answer(&page, true),
                    "answer-all" => guards::answer(&page, false),
                    "devtools" => guards::devtools(&page),
                    _ => {}
                }
            }
            std::thread::sleep(Duration::from_secs(5));
            let go = |path: String| {
                log(&format!("-- {path}"));
                page.navigate(format!("http://127.0.0.1:{port}/{path}").parse().unwrap())
                    .map_err(text)?;
                std::thread::sleep(Duration::from_secs(5));
                Ok::<_, String>(())
            };
            go(format!("ways/{tag}-second"))?;
            let run = |script: String| {
                log(&format!("-- {script}"));
                page.eval(script).map_err(text)?;
                std::thread::sleep(Duration::from_secs(2));
                Ok::<_, String>(())
            };
            let here = format!("http://localhost:{port}/HERE/{tag}");
            run(format!("window.open('{here}/window-open')"))?;
            run(format!("location.href = '{here}/page-moves'"))?;
            run(format!("location.href = 'http://127.0.0.2:{port}/to/{tag}/page-redirected'"))?;
            run(format!("const a = document.createElement('a'); a.href = '{here}/new-tab'; a.target = '_blank'; document.body.append(a); a.click()"))?;
            run("fetch('/STILL-HERE/x')".into())?;
            page.close().map_err(text)?;
            std::thread::sleep(Duration::from_secs(1));
        }
    }
    Ok(())
}
