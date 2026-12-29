//! The page the check opens, on this computer alone. The page says here what
//! was done to it.

use crate::web_page::blocked_address::is_blocked;
use parking_lot::Mutex;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::Url;

const PAGE: &str = r#"<!doctype html><title>Check</title>
<style>
  body { margin: 0; height: 5000px }
  button, input { position: fixed; top: 0; width: 50vw; height: 50vh; border: 0; font-size: 30px }
  button { left: 0; background: #10c010 }
  input { left: 50vw; background: #ddd }
</style>
<button>Button</button><input>
<script>
  const say = (what) => fetch('/said', { method: 'POST', body: what })
  const button = document.querySelector('button')
  const field = document.querySelector('input')
  button.onclick = (event) => say(`click ${event.isTrusted} ${event.detail}`)
  button.ondblclick = () => say('dblclick')
  field.oninput = () => say(`field ${field.value}`)
  onkeydown = (event) => say(`key ${event.key}`)
  onscroll = () => scrollY > 100 && say('scrolled')
  let frames = 0
  const draw = () => (++frames % 60 ? 0 : say(`drew ${frames}`), requestAnimationFrame(draw))
  draw()
  onload = async () => {
    const shell = window.__TAURI_INTERNALS__
    await Promise.resolve(shell?.invoke('plugin:app|version'))
      .then((version) => say(version ? 'reached the app' : 'no app there'))
      .catch(() => say('refused by the app'))
    say(`loaded ${innerWidth}x${innerHeight}`)
  }
</script>"#;

/// Stands for the app's own page, which hides what lies under it.
const APP_PAGE: &str = r"<!doctype html><title>App</title><body style='background: #1030a0'>
<script>
  onkeydown = ({ key }) => fetch('/said', { method: 'POST', body: `app key ${key}` })
</script>";

/// Where the check's pages are, which stand for the web. All else of this
/// computer is as closed to them as in the app; a Mac has no second address.
const WEB: [&str; 2] = [
    "127.0.0.1",
    if cfg!(target_os = "macos") {
        "127.0.0.1"
    } else {
        "127.0.0.2"
    },
];

/// A name that leads to this computer, in a "/by-name/" address: is_blocked
/// knows this one, for want of one it doesn't know that needs no network, so
/// `guard` lets it go on to the proxy. A Mac takes "localhost" itself past any
/// proxy, and no other name.
const NAME_HERE: &str = if cfg!(target_os = "macos") {
    "here.localhost"
} else {
    "localhost"
};

/// A page that asks for this computer in the ways a page can by itself: by a
/// name, by the one no proxy sees on a Mac, and sent there by a site.
fn asks_here(port: u16) -> String {
    if let Ok(hosts) = std::env::var("TRIAL_HOSTS") {
        return hosts
            .split(',')
            .map(|host| {
                let to = |way: &str| format!("{host}:{port}/by-name/{way}-{host}");
                format!(
                    r#"<img src="http://{}"><iframe src="http://{}"></iframe><img src="/goes/{}"><iframe src="/goes/{}"></iframe>
<script>fetch('http://{}', {{ mode: 'no-cors' }}).catch(() => 0); new WebSocket('ws://{}')</script>"#,
                    to("picture"), to("frame"), to("sent-picture"), to("sent-frame"), to("fetch"), to("socket")
                )
            })
            .chain([String::from(
                "<script>fetch('https://example.com/', { mode: 'no-cors' }).then(() => 'opens', (e) => 'fails ' + e)
                    .then((how) => fetch('/said', { method: 'POST', body: 'came WEB ' + how }))</script>",
            )])
            .collect::<String>();
    }
    let here = format!("localhost:{port}/here");
    format!(
        r#"<!doctype html><img src="http://{NAME_HERE}:{port}/by-name/picture">
<img src="/name-leads-here"><img src="http://{here}/picture"><script src="http://{here}/script"></script>
<script>
  fetch('http://{here}/fetch', {{ mode: 'no-cors' }})
  new WebSocket('ws://{here}/socket')
</script>"#
    )
}

/// The frames of `leads_here`.
pub const FRAMES: [&str; 9] = [
    "name",
    "number",
    "ipv6",
    "object",
    "script",
    "moved",
    "nested",
    "nested-twice",
    "redirect",
];

/// Leads its frames to this computer, each in a way of its own.
fn leads_here(port: u16) -> String {
    let [near, far] = WEB.map(|host| format!("http://{host}:{port}"));
    let here = format!("http://localhost:{port}/here");
    format!(
        r#"<!doctype html><title>Leads here</title>
<iframe src="{here}/name"></iframe>
<iframe src="http://127.0.0.3:{port}/here/number"></iframe>
<iframe src="http://[::1]:{port}/here/ipv6"></iframe>
<object data="{here}/object" type="text/html"></object>
<iframe id="moved"></iframe>
<iframe src="{near}/frames/nested"></iframe>
<iframe src="{far}/holds/nested-twice"></iframe>
<iframe src="{far}/redirects/redirect"></iframe>
<script>
  const say = (what) => fetch('/said', {{ method: 'POST', body: what }})
  const made = document.createElement('iframe')
  made.src = '{here}/script'
  document.body.append(made)
  document.querySelector('#moved').contentWindow.location.href = '{here}/moved'
  onload = () => say('page with frames')
</script>"#
    )
}

/// What a browser would open in a window of its own: a drop-down list and a new
/// tab.
const SECOND_PAGE: &str = r#"<!doctype html><title>Second</title>
<style>
  body { margin: 0 }
  select, a { position: fixed; top: 0; width: 50vw; height: 25vh; font-size: 20px }
  select { left: 0 }
  a { left: 50vw; background: #ddd }
</style>
<select><option>One<option>Two<option>Three</select><a href="/third" target="_blank">New tab</a>
<script>
  const say = (what) => fetch('/said', { method: 'POST', body: what })
  const select = document.querySelector('select')
  select.onchange = () => say(`chose ${select.value}`)
  // The list is drawn in the page: where its middle row is.
  new MutationObserver(() => {
    const box = document.documentElement.lastElementChild
    if (box.localName !== 'div') return
    const { x, y, height } = box.getBoundingClientRect()
    say(`list ${(x + 20) / innerWidth} ${(y + height / 2) / innerHeight}`)
  }).observe(document.documentElement, { childList: true })
  onload = () => say('second page')
</script>"#;

/// The page a new tab leads to. It says when it is clicked.
const THIRD_PAGE: &str = r#"<!doctype html><title>Third</title><body style="height: 100vh">
<script>
  const say = (what) => fetch('/said', { method: 'POST', body: what })
  onclick = () => say('third page clicked')
  onload = () => say('third page')
</script>"#;

pub struct Site {
    port: u16,
    said: Arc<Mutex<Vec<String>>>,
}

impl Site {
    pub fn open() -> Site {
        let first = TcpListener::bind((WEB[0], 0)).expect("no free port");
        let port = first.local_addr().expect("no address").port();
        let said = Arc::new(Mutex::new(Vec::new()));
        // Not every system has them all; none goes where nobody listens.
        let others = [WEB[1], "127.0.0.3", "::1"];
        let others = others.map(|host| TcpListener::bind((host, port)).ok());
        let bind = std::env::var("TRIAL_BIND").unwrap_or_default();
        let own: Vec<_> = bind
            .split(',')
            .map(|host| {
                let bound = TcpListener::bind((host, port));
                println!("trial listens on {host}: {}", bound.is_ok());
                bound.ok()
            })
            .collect();
        for listener in others.into_iter().chain(own).flatten().chain([first]) {
            let heard = said.clone();
            std::thread::spawn(move || {
                for stream in listener.incoming().flatten() {
                    let heard = heard.clone();
                    std::thread::spawn(move || {
                        let _ = answer(stream, port, &heard);
                    });
                }
            });
        }
        Site { port, said }
    }

    /// Its addresses, as the web is to the page.
    pub fn web(&self) -> Vec<SocketAddr> {
        WEB.map(|host| SocketAddr::new(host.parse().expect("an address"), self.port))
            .into()
    }

    pub fn address(&self, path: &str) -> String {
        format!("http://{}:{}{path}", WEB[0], self.port)
    }

    /// What the app asks of every address a page or its frame goes to
    /// (src/web_page/open_page.rs), but for the check's own site. It writes down
    /// what it refuses.
    pub fn guard(&self) -> impl Fn(&Url) -> bool + Send + 'static {
        let said = self.said.clone();
        move |url| {
            let is_web = url.host_str().is_some_and(|host| WEB.contains(&host));
            let is_unknown_name = url.path().starts_with("/by-name/");
            let may_go = is_web || is_unknown_name || !is_blocked(url, &[]);
            if !may_go {
                said.lock().push(format!("refused {}", url.path()));
            }
            may_go
        }
    }

    /// The page tried to go to this computer in this `way`, and was refused.
    pub fn refuses(&self, way: &str) -> Result<(), String> {
        self.hears(&format!("refused /here/{way}"))
    }

    /// Refused is not enough: nothing may arrive, nor soon after.
    pub fn lets_nothing_in(&self) -> Result<(), String> {
        std::thread::sleep(Duration::from_secs(1));
        let said = self.said.lock();
        let came: Vec<_> = said.iter().filter(|it| it.starts_with("came ")).collect();
        if std::env::var_os("TRIAL").is_some() {
            println!("trial: {} came: {came:?}", came.len());
            return Ok(());
        }
        if came.is_empty() {
            return Ok(());
        }
        Err(format!("the page went to this computer: {came:?}"))
    }

    /// How a page itself goes to this computer: each way, and its script.
    pub fn ways_of_the_page(&self) -> [(&'static str, String); 4] {
        let here = format!("http://localhost:{}/here", self.port);
        let redirects = format!("http://{}:{}/redirects", WEB[1], self.port);
        [
            ("page", format!("location.href = '{here}/page'")),
            ("page-redirect", format!("location.href = '{redirects}/page-redirect'")),
            ("window", format!("open('{here}/window')")),
            (
                "tab",
                format!(
                    "document.body.insertAdjacentHTML('beforeend', '<a href=\"{here}/tab\" target=_blank>');
                     document.querySelector('a').click()"
                ),
            ),
        ]
    }

    pub fn has_heard(&self, what: &str) -> bool {
        self.said.lock().iter().any(|said| said == what)
    }

    /// What the page said after `word`, once it did.
    pub fn hears_after(&self, word: &str) -> Result<String, String> {
        let until = Instant::now() + Duration::from_secs(30);
        while Instant::now() < until {
            let said = self.said.lock();
            if let Some(rest) = said.iter().find_map(|said| said.strip_prefix(word)) {
                return Ok(rest.trim().to_owned());
            }
            drop(said);
            std::thread::sleep(Duration::from_millis(50));
        }
        Err(format!("the page never said \"{word}\""))
    }

    /// Whether the page says `what` in time; else what it said instead.
    pub fn hears(&self, what: &str) -> Result<(), String> {
        self.hears_again(what, 1)
    }

    pub fn hears_again(&self, what: &str, times: usize) -> Result<(), String> {
        let until = Instant::now() + Duration::from_secs(30);
        while Instant::now() < until {
            if self.said.lock().iter().filter(|said| *said == what).count() >= times {
                return Ok(());
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        Err(format!(
            "the page never said \"{what}\", but {:?}",
            self.said.lock()
        ))
    }
}

fn answer(stream: TcpStream, port: u16, said: &Mutex<Vec<String>>) -> std::io::Result<()> {
    let mut reader = BufReader::new(stream);
    let mut request = String::new();
    reader.read_line(&mut request)?;
    let mut length = 0;
    loop {
        let mut header = String::new();
        reader.read_line(&mut header)?;
        if header.trim().is_empty() {
            break;
        }
        if let Some(value) = header.to_ascii_lowercase().strip_prefix("content-length:") {
            length = value.trim().parse().unwrap_or(0);
        }
    }
    let mut body = vec![0; length];
    reader.read_exact(&mut body)?;
    let path = request.split(' ').nth(1).unwrap_or("/");
    let (kind, way) = path[1..].split_once('/').unwrap_or((&path[1..], ""));
    let here = format!("http://localhost:{port}/here/{way}");
    let mut status = "200 OK".to_owned();
    let page = match kind {
        "said" => {
            said.lock()
                .push(String::from_utf8_lossy(&body).into_owned());
            String::new()
        }
        "here" => {
            said.lock().push(format!("came {way}"));
            String::new()
        }
        "frames" => format!("<iframe src='{here}'></iframe>"),
        "holds" => format!(
            "<iframe src='http://{}:{port}/frames/{way}'></iframe>",
            WEB[0]
        ),
        "redirects" => {
            status = format!("302 Found\r\nLocation: {here}");
            String::new()
        }
        "by-name" => {
            said.lock().push(format!("came {way} by a name"));
            String::new()
        }
        "name-leads-here" => {
            said.lock().push(format!("asked {kind}"));
            status = format!("302 Found\r\nLocation: http://{NAME_HERE}:{port}/by-name/redirect");
            String::new()
        }
        "asks-here" => {
            said.lock().push(format!("asked {kind}"));
            asks_here(port)
        }
        "goes" => {
            status = format!("302 Found\r\nLocation: http://{way}");
            String::new()
        }
        "leads-here" => leads_here(port),
        "second" => SECOND_PAGE.into(),
        "third" => THIRD_PAGE.into(),
        "app" => APP_PAGE.into(),
        _ => PAGE.into(),
    };
    write!(
        reader.get_mut(),
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{page}",
        page.len()
    )
}
