//! The page the check opens, on this computer alone. The page says here what
//! was done to it.

use parking_lot::Mutex;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::Arc;
use std::time::{Duration, Instant};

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

/// A name that leads to this computer. is_blocked knows it, for want of one it
/// doesn't know that needs no network: main.rs lets it go on to the proxy. A Mac
/// takes "localhost" itself past any proxy, and no other name.
const NAME_HERE: &str = if cfg!(target_os = "macos") {
    "here.localhost"
} else {
    "localhost"
};

/// A page that asks for this computer in the ways a page can by itself: by a
/// name, by the name no proxy sees on a Mac, and sent there by a site.
fn loads_here(port: u16) -> String {
    format!(
        r#"<!doctype html><img src="http://{NAME_HERE}:{port}/by-name"><img src="/leads-here">
<img src="http://localhost:{port}/by-name"><script src="http://localhost:{port}/by-name"></script>
<script>
  fetch('http://localhost:{port}/by-name', {{ mode: 'no-cors' }})
  new WebSocket('ws://localhost:{port}/by-name')
</script>"#
    )
}

/// Stands for the app's own page, which hides what lies under it.
const APP_PAGE: &str = r"<!doctype html><title>App</title><body style='background: #1030a0'>
<script>
  onkeydown = ({ key }) => fetch('/said', { method: 'POST', body: `app key ${key}` })
</script>";

/// What a browser would open in a window of its own: a drop-down list and a new
/// tab. And a frame of this computer, by the name a page may never go to.
fn second_page(port: u16) -> String {
    format!(
        r#"<!doctype html><title>Second</title>
<style>
  body {{ margin: 0 }}
  select, a {{ position: fixed; top: 0; width: 50vw; height: 25vh; font-size: 20px }}
  select {{ left: 0 }}
  a {{ left: 50vw; background: #ddd }}
</style>
<select><option>One<option>Two<option>Three</select><a href="/third" target="_blank">New tab</a>
<iframe src="http://localhost:{port}/framed"></iframe>
<script>
  const say = (what) => fetch('/said', {{ method: 'POST', body: what }})
  const select = document.querySelector('select')
  select.onchange = () => say(`chose ${{select.value}}`)
  // The list is drawn in the page: where its middle row is.
  new MutationObserver(() => {{
    const box = document.documentElement.lastElementChild
    if (box.localName !== 'div') return
    const {{ x, y, height }} = box.getBoundingClientRect()
    say(`list ${{(x + 20) / innerWidth}} ${{(y + height / 2) / innerHeight}}`)
  }}).observe(document.documentElement, {{ childList: true }})
  onload = () => say('second page')
</script>"#
    )
}

/// The page a new tab leads to. It says when it is clicked.
const THIRD_PAGE: &str = r#"<!doctype html><title>Third</title><body style="height: 100vh">
<script>
  const say = (what) => fetch('/said', { method: 'POST', body: what })
  onclick = () => say('third page clicked')
  onload = () => say('third page')
</script>"#;

pub struct Site {
    pub port: u16,
    said: Arc<Mutex<Vec<String>>>,
}

impl Site {
    pub fn open() -> Site {
        let listener = TcpListener::bind(("127.0.0.1", 0)).expect("no free port");
        let port = listener.local_addr().expect("no address").port();
        let said = Arc::new(Mutex::new(Vec::new()));
        let heard = said.clone();
        std::thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                let heard = heard.clone();
                std::thread::spawn(move || {
                    let _ = answer(stream, port, &heard);
                });
            }
        });
        Site { port, said }
    }

    pub fn address(&self, path: &str) -> String {
        format!("http://127.0.0.1:{}{path}", self.port)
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
    let page = match request.split(' ').nth(1) {
        Some("/said") => {
            said.lock()
                .push(String::from_utf8_lossy(&body).into_owned());
            String::new()
        }
        Some("/framed") => {
            said.lock().push("framed".into());
            String::new()
        }
        Some(path @ "/leads-here") => {
            said.lock().push(format!("asked {path}"));
            return write!(
                reader.get_mut(),
                "HTTP/1.1 302 Found\r\nLocation: http://{NAME_HERE}:{port}/by-name\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
            );
        }
        Some(path @ "/loads-here") => {
            said.lock().push(format!("asked {path}"));
            loads_here(port)
        }
        Some("/by-name") => {
            said.lock().push("reached by name".into());
            String::new()
        }
        Some("/second") => second_page(port),
        Some("/third") => THIRD_PAGE.into(),
        Some("/app") => APP_PAGE.into(),
        _ => PAGE.into(),
    };
    write!(
        reader.get_mut(),
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{page}",
        page.len()
    )
}
