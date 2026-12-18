//! hostfx-dev: a STAND-IN for CH-292's `church-hub-audio` daemon, serving only `fx.*` on the null devices
//! (`null`, `null-loopback`), so the server and its e2e tests drive the real engine with no sound card. It is
//! removed when church-hub-audio routes `fx.*` to `church_hub_hostfx::commands::handle`.
//!
//! Stdio JSON lines: `{id, action, args}` → `{id, result}` or `{id, error: {code, message}}`, and id-less
//! `{event, …}` lines. It ticks the engine four times a second, and exits 30 s after stdin closed once no slot
//! is left.
//!
//!   hostfx-dev [--data-dir <dir>]

use church_hub_hostfx::commands;
use church_hub_hostfx::engine::{Emit, Engine};
use church_hub_hostfx::io::NullStreams;
use serde_json::{json, Value};
use std::io::{BufRead, Write};
use std::path::PathBuf;
use std::sync::{mpsc, Arc, Mutex};
use std::time::{Duration, Instant};

const TICK: Duration = Duration::from_millis(250);
const LINGER: Duration = Duration::from_secs(30);

enum Input {
    Line(String),
    Tick,
    Closed,
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let data_dir = args.iter().position(|a| a == "--data-dir").and_then(|i| args.get(i + 1)).map(PathBuf::from);
    let out = Arc::new(Mutex::new(std::io::stdout()));
    let write = {
        let out = out.clone();
        move |line: &Value| {
            let mut out = out.lock().unwrap_or_else(|p| p.into_inner());
            // The server gone: stdin closes too, and the loop ends there.
            let _ = writeln!(out, "{line}").and_then(|_| out.flush());
        }
    };
    let events = write.clone();
    let emit: Emit = Arc::new(move |name: &str, fields: Value| {
        let mut line = match fields {
            Value::Object(map) => map,
            _ => Default::default(),
        };
        line.insert("event".into(), Value::String(name.into()));
        events(&Value::Object(line));
    });

    let (tx, rx) = mpsc::channel();
    let lines = tx.clone();
    std::thread::spawn(move || {
        for line in std::io::stdin().lock().lines() {
            let Ok(line) = line else { break };
            if lines.send(Input::Line(line)).is_err() {
                return;
            }
        }
        let _ = lines.send(Input::Closed);
    });
    std::thread::spawn(move || {
        while tx.send(Input::Tick).is_ok() {
            std::thread::sleep(TICK);
        }
    });

    let mut streams = NullStreams::default();
    let mut engine = Engine::new(data_dir, emit);
    let mut closed_at: Option<Instant> = None;
    let mut idle_since = Instant::now();
    eprintln!("hostfx-dev {} ready (pid {})", env!("CARGO_PKG_VERSION"), std::process::id());
    for input in rx {
        match input {
            Input::Line(line) => {
                let line = line.trim();
                if line.is_empty() {
                    continue;
                }
                write(&reply(&mut engine, &mut streams, line));
            }
            Input::Tick => {
                engine.tick(&mut streams);
                streams.collect();
            }
            Input::Closed => closed_at = Some(Instant::now()),
        }
        if !engine.is_idle() {
            idle_since = Instant::now();
        }
        if closed_at.is_some() && idle_since.elapsed() >= LINGER {
            break;
        }
    }
    engine.shutdown(&mut streams);
    eprintln!("hostfx-dev: exiting");
}

fn reply(engine: &mut Engine, streams: &mut NullStreams, line: &str) -> Value {
    let request: Value = match serde_json::from_str(line) {
        Ok(request) => request,
        Err(e) => return json!({ "id": null, "error": { "code": "bad_request", "message": format!("Not a request: {e}") } }),
    };
    let id = request.get("id").cloned().unwrap_or(Value::Null);
    let Some(action) = request.get("action").and_then(Value::as_str) else {
        return json!({ "id": id, "error": { "code": "bad_request", "message": "A request needs an action" } });
    };
    if !action.starts_with("fx.") {
        return json!({ "id": id, "error": { "code": "unknown_action", "message": format!("No action {action}") } });
    }
    let args = request.get("args").cloned().unwrap_or(Value::Null);
    match commands::handle(engine, streams, action, args) {
        Ok(result) => json!({ "id": id, "result": result }),
        Err(message) => json!({ "id": id, "error": { "code": "failed", "message": message } }),
    }
}
