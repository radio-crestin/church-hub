//! The request loop. Requests run one at a time, in order, on this thread; a reader thread feeds it stdin's lines
//! and a ticker checks the streams twice a second. When the streams open or all close it says so
//! (`process.busy`), so the server knows when it may close stdin; stdin closed, it drops every stream and exits.

use crate::engine::Engine;
use crate::modules;
use crate::out::Out;
use crate::protocol::{Failure, Reply, Request};
use crate::registry::{Ctx, Registry};
use crate::respond::Deferred;
use serde_json::{json, Value};
use std::sync::mpsc;
use std::time::{Duration, Instant};

const TICK: Duration = Duration::from_millis(500);

enum Input {
    Line(String),
    /// A line that couldn't be read as a request: why.
    Bad(&'static str),
    Tick,
    Closed,
}

/// The longest request line read; a longer one is answered with an error and skipped. 16 MiB, as the plug-in
/// protocol's: an `fx.upsertSlot` carries each installed plug-in's saved state, base64, which can reach megabytes.
pub const MAX_LINE_BYTES: usize = 16 << 20;

/// Reads `input` line by line into `send`, never holding more than MAX_LINE_BYTES of one line: a line too long
/// or not UTF-8 is reported and skipped, and only the end of input (or a read error) ends it.
fn read_lines(mut input: impl std::io::BufRead, send: impl Fn(Input) -> bool) {
    let mut line = Vec::new();
    let mut too_long = false;
    loop {
        let (consumed, ended) = match input.fill_buf() {
            Ok([]) => break,
            Ok(buf) => {
                let end = buf.iter().position(|b| *b == b'\n');
                let take = end.map_or(buf.len(), |i| i + 1);
                let chunk = &buf[..end.unwrap_or(buf.len())];
                if !too_long && line.len() + chunk.len() <= MAX_LINE_BYTES {
                    line.extend_from_slice(chunk);
                } else {
                    too_long = true;
                    line.clear();
                }
                (take, end.is_some())
            }
            Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
            Err(e) => {
                crate::log!(Error, "stdin: {e}");
                break;
            }
        };
        input.consume(consumed);
        if !ended {
            continue;
        }
        let message = if too_long {
            Input::Bad("A request line longer than 1 MiB")
        } else {
            match String::from_utf8(std::mem::take(&mut line)) {
                Ok(text) => Input::Line(text),
                Err(_) => Input::Bad("A request line that is not UTF-8"),
            }
        };
        too_long = false;
        line.clear();
        if !send(message) {
            return;
        }
    }
    send(Input::Closed);
}

pub fn serve() {
    let (tx, rx) = mpsc::channel();
    let lines = tx.clone();
    std::thread::Builder::new()
        .name("stdin".into())
        .spawn(move || read_lines(std::io::stdin().lock(), |input| lines.send(input).is_ok()))
        .expect("stdin thread");
    std::thread::Builder::new()
        .name("ticker".into())
        .spawn(move || {
            while tx.send(Input::Tick).is_ok() {
                std::thread::sleep(TICK);
            }
        })
        .expect("ticker thread");

    crate::log!(
        Info,
        "church-hub-audio {} ready (pid {})",
        env!("CARGO_PKG_VERSION"),
        std::process::id()
    );
    let mut server = Server::new(Out::stdout(), modules::all());
    for input in rx {
        match input {
            Input::Line(line) => server.line(&line),
            Input::Bad(why) => server.refuse(why),
            Input::Tick => server.tick(),
            Input::Closed => break,
        }
    }
    crate::log!(Info, "stdin closed, exiting");
}

pub struct Server {
    out: Out,
    engine: Engine,
    registry: Registry,
    busy: bool,
    /// Requests answered later by their module (`Ctx::defer`), timed out on the tick.
    deferred: Vec<Deferred>,
}

impl Server {
    pub fn new(out: Out, modules: Vec<Box<dyn crate::registry::Module>>) -> Self {
        Self {
            out,
            engine: Engine::default(),
            registry: Registry::new(modules),
            busy: false,
            deferred: Vec::new(),
        }
    }

    pub fn line(&mut self, line: &str) {
        let line = line.trim();
        if line.is_empty() {
            return;
        }
        let reply = match serde_json::from_str::<Request>(line) {
            Ok(request) => {
                crate::log!(Debug, "→ {} {}", request.action, request.args);
                let mut ctx = Ctx::for_request(&mut self.engine, &self.out, request.id.clone());
                let outcome = self
                    .registry
                    .handle(&request.action, request.args, &mut ctx);
                match (ctx.take_deferred(), outcome) {
                    (None, outcome) => Some(Reply::of(request.id, outcome)),
                    (Some(deferred), Ok(_)) => {
                        self.deferred.push(deferred);
                        None
                    }
                    (Some(deferred), Err(failure)) => {
                        deferred.fail(&self.out, failure);
                        None
                    }
                }
            }
            Err(e) => Some(Reply::of(
                request_id(line),
                Err(Failure::bad_request(format!("Not a request: {e}"))),
            )),
        };
        if let Some(reply) = reply {
            self.out.line(&reply);
        }
        self.say_if_busy_changed();
    }

    /// A line that couldn't be read: an error with no id (none could be read), and on to the next.
    pub fn refuse(&mut self, why: &str) {
        crate::log!(Warning, "{why}: skipped");
        self.out
            .line(&Reply::of(Value::Null, Err(Failure::bad_request(why))));
    }

    pub fn tick(&mut self) {
        for (device, why) in self.engine.check() {
            self.out.event(
                "devices.streamLost",
                json!({ "deviceId": device, "reason": why }),
            );
            let mut ctx = Ctx::new(&mut self.engine, &self.out);
            self.registry.stream_lost(&device, why, &mut ctx);
        }
        let mut ctx = Ctx::new(&mut self.engine, &self.out);
        self.registry.tick(&mut ctx);
        let (out, now) = (&self.out, Instant::now());
        self.deferred.retain(|deferred| deferred.waits(out, now));
        self.say_if_busy_changed();
    }

    fn say_if_busy_changed(&mut self) {
        let busy = !self.engine.is_idle() || self.registry.busy();
        if busy != self.busy {
            self.busy = busy;
            self.out.event("process.busy", json!({ "busy": busy }));
        }
    }
}

/// A broken line's id, when one can still be read from it, so its caller hears back.
fn request_id(line: &str) -> Value {
    serde_json::from_str::<Value>(line)
        .ok()
        .and_then(|v| v.get("id").cloned())
        .unwrap_or(Value::Null)
}

/// Tests: a request's reply, the loop ticking meanwhile, as one deferred (a recording's stop) answers from its own
/// thread; events that come first are dropped.
#[cfg(test)]
pub fn reply_to(
    server: &mut Server,
    lines: &crate::out::capture::Lines,
    action: &str,
    args: Value,
) -> Value {
    server.line(&json!({ "id": 1, "action": action, "args": args }).to_string());
    let until = Instant::now() + Duration::from_secs(10);
    loop {
        if let Some(reply) = lines.take().into_iter().find(|l| l.get("event").is_none()) {
            return reply;
        }
        assert!(Instant::now() < until, "no reply to {action}");
        std::thread::sleep(Duration::from_millis(10));
        server.tick();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::out::capture::Lines;

    fn server() -> (Server, Lines) {
        let lines = Lines::default();
        (Server::new(lines.out(), modules::all()), lines)
    }

    #[test]
    fn answers_hello_with_its_modules() {
        let (mut server, lines) = server();
        server.line(r#"{"id":1,"action":"process.hello"}"#);
        let reply = &lines.take()[0];
        assert_eq!(reply["id"], 1);
        assert_eq!(
            reply["result"]["modules"],
            json!([
                "devices",
                "fx",
                "record",
                "play",
                "acoustics",
                "measure",
                "listen",
                "monitor",
                "broadcast",
                "card",
                "speech"
            ])
        );
    }

    #[test]
    fn says_what_went_wrong_by_code() {
        let (mut server, lines) = server();
        server.line(r#"{"id":"a","action":"nope.list"}"#);
        server.line(r#"{"id":2,"action":"devices.list","args":{"refresh":"yes"}}"#);
        server.line(r#"{"id":3,"action":}"#);
        server.line(r#"{"id":4}"#);
        let replies = lines.take();
        let codes: Vec<_> = replies
            .iter()
            .map(|r| (r["id"].clone(), r["error"]["code"].clone()))
            .collect();
        assert_eq!(
            codes,
            vec![
                (json!("a"), json!("unknown_action")),
                (json!(2), json!("bad_request")),
                (Value::Null, json!("bad_request")),
                (json!(4), json!("bad_request"))
            ]
        );
    }

    #[test]
    fn skips_a_line_too_long_or_not_utf8_and_reads_on() {
        let mut input = Vec::new();
        input.extend_from_slice(b"{\"id\":1,\"action\":\"process.hello\"}\n");
        input.extend(std::iter::repeat_n(b'x', MAX_LINE_BYTES + 10));
        input.extend_from_slice(b"\n\xff\xfe\n{\"id\":2,\"action\":\"process.hello\"}\n");
        let read = std::sync::Mutex::new(Vec::new());
        read_lines(
            std::io::BufReader::with_capacity(4096, input.as_slice()),
            |i| {
                read.lock().unwrap().push(match i {
                    Input::Line(l) => format!("line {}", &l[..8]),
                    Input::Bad(why) => format!("bad {why}"),
                    Input::Tick => "tick".into(),
                    Input::Closed => "closed".into(),
                });
                true
            },
        );
        assert_eq!(
            read.into_inner().unwrap(),
            vec![
                "line {\"id\":1,",
                "bad A request line longer than 1 MiB",
                "bad A request line that is not UTF-8",
                "line {\"id\":2,",
                "closed"
            ]
        );
    }

    /// `test.slow {ms, timeoutMs}` answers `{slept}` from its own thread after `ms`; `test.forget` defers and never
    /// answers; `test.fail` defers and then fails.
    struct Slow;

    impl crate::registry::Module for Slow {
        fn namespace(&self) -> &'static str {
            "test"
        }
        fn handle(&mut self, action: &str, args: Value, ctx: &mut Ctx) -> Result<Value, Failure> {
            let ms = |key: &str| Duration::from_millis(args[key].as_u64().unwrap_or(1000));
            let responder = ctx.defer(ms("timeoutMs"));
            match action {
                "slow" => {
                    let slept = ms("ms");
                    std::thread::spawn(move || {
                        std::thread::sleep(slept);
                        if !responder.is_cancelled() {
                            responder.reply(Ok(json!({ "slept": slept.as_millis() as u64 })));
                        }
                    });
                    Ok(Value::Null)
                }
                "forget" => Ok(Value::Null),
                _ => Err(Failure::failed("No")),
            }
        }
    }

    fn slow_server() -> (Server, Lines) {
        let lines = Lines::default();
        let mut modules = modules::all();
        modules.push(Box::new(Slow));
        (Server::new(lines.out(), modules), lines)
    }

    #[test]
    fn a_slow_action_answers_later_without_holding_up_a_fast_one() {
        let (mut server, lines) = slow_server();
        let started = Instant::now();
        server.line(r#"{"id":1,"action":"test.slow","args":{"ms":300}}"#);
        server.line(r#"{"id":2,"action":"process.hello"}"#);
        assert!(started.elapsed() < Duration::from_millis(150));
        let first = lines.take();
        assert_eq!(first.len(), 1);
        assert_eq!(first[0]["id"], 2);
        std::thread::sleep(Duration::from_millis(450));
        assert_eq!(
            lines.take(),
            vec![json!({ "id": 1, "result": { "slept": 300 } })]
        );
        server.tick();
        assert!(server.deferred.is_empty());
    }

    #[test]
    fn a_deferred_action_times_out_once_and_its_late_answer_is_dropped() {
        let (mut server, lines) = slow_server();
        server.line(r#"{"id":"s","action":"test.slow","args":{"ms":300,"timeoutMs":50}}"#);
        server.tick();
        assert!(lines.take().is_empty());
        std::thread::sleep(Duration::from_millis(80));
        server.tick();
        let replies = lines.take();
        assert_eq!(replies.len(), 1);
        assert_eq!(replies[0]["id"], "s");
        assert_eq!(replies[0]["error"]["code"], "timeout");
        std::thread::sleep(Duration::from_millis(350));
        assert!(lines.take().is_empty());
    }

    #[test]
    fn a_deferred_action_left_unanswered_or_failed_answers_once() {
        let (mut server, lines) = slow_server();
        server.line(r#"{"id":1,"action":"test.forget"}"#);
        server.line(r#"{"id":2,"action":"test.fail"}"#);
        let codes: Vec<_> = lines
            .take()
            .iter()
            .map(|r| (r["id"].clone(), r["error"]["code"].clone()))
            .collect();
        assert_eq!(
            codes,
            vec![(json!(1), json!("failed")), (json!(2), json!("failed"))]
        );
        server.tick();
        assert!(lines.take().is_empty());
        assert!(server.deferred.is_empty());
    }

    #[test]
    fn lists_devices_with_the_null_one_last() {
        let (mut server, lines) = server();
        server.line(r#"{"id":1,"action":"devices.list"}"#);
        let devices = lines.take()[0]["result"]["devices"]
            .as_array()
            .unwrap()
            .clone();
        assert_eq!(devices.last().unwrap()["id"], "null");
    }
}
