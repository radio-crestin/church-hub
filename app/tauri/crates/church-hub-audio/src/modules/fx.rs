//! `fx.*`: Host FX, effects on the console's USB audio (church-hub-hostfx, its `commands` list the actions). The
//! engine is made on the first fx action and runs its processor as one node on the device's stream only while a
//! slot is active; its events (`fx.state`, `fx.meters`…) go out as id-less lines. `fx.ping` answers later
//! (`Ctx::defer`): its capture takes half a second, and the requests after it are answered meanwhile. So do the
//! actions that ask an installed plug-in's host (`fx.pluginParams`, `fx.pluginState`…): they run on that host's
//! own request thread, so a slow or hung plug-in never holds up recordings, Listen or the monitors.
//!
//! The plug-in scan's cache and saved plug-in presets are kept in `$CHURCH_HUB_AUDIO_DATA_DIR/fx` (none: in
//! memory and a temporary folder).

use crate::engine::Engine as Streams;
use crate::out::Out;
use crate::protocol::Failure;
use crate::registry::{Ctx, Module};
use audio_io::{Node, NodeId, Stream, StreamOptions};
use church_hub_hostfx::engine::{Emit, PingDone};
use church_hub_hostfx::{commands, io, Engine};
use serde_json::Value;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

/// The capture's half second and the engine's own two-second limit, with a tick to spare.
const PING_TIMEOUT: Duration = Duration::from_secs(4);
/// A plug-in call asks its host once or twice (10 s each at most) and may wait behind another: answered `timeout`
/// before the server's own 30 s give up.
const PLUGIN_TIMEOUT: Duration = Duration::from_secs(25);

#[derive(Default)]
pub struct Fx {
    engine: Option<Engine>,
}

impl Fx {
    fn engine(&mut self, out: &Out) -> &mut Engine {
        self.engine.get_or_insert_with(|| {
            let out = out.clone();
            let emit: Emit = Arc::new(move |name: &str, fields: Value| out.event(name, fields));
            let data_dir = std::env::var_os("CHURCH_HUB_AUDIO_DATA_DIR")
                .map(|dir| PathBuf::from(dir).join("fx"));
            Engine::new(data_dir, emit)
        })
    }
}

impl Module for Fx {
    fn namespace(&self) -> &'static str {
        "fx"
    }

    fn handle(&mut self, action: &str, args: Value, ctx: &mut Ctx) -> Result<Value, Failure> {
        let engine = self.engine(ctx.out);
        if action == "ping" {
            commands::ping(engine, args, || {
                let responder = ctx.defer(PING_TIMEOUT);
                let done: PingDone = Box::new(move |result| {
                    responder.reply(
                        result
                            .and_then(|r| serde_json::to_value(r).map_err(|e| e.to_string()))
                            .map_err(Failure::failed),
                    )
                });
                done
            })
            .map_err(Failure::bad_request)?;
            return Ok(Value::Null);
        }
        if let Some(call) = commands::plugin_call(engine, action, &args) {
            let call = call?;
            let responder = ctx.defer(PLUGIN_TIMEOUT);
            call.run_off(move |outcome| responder.reply(outcome.map_err(Failure::failed)));
            return Ok(Value::Null);
        }
        Ok(commands::handle(engine, ctx.engine, action, args)?)
    }

    fn stream_lost(&mut self, device: &str, reason: &str, ctx: &mut Ctx) {
        if let Some(engine) = self.engine.as_mut() {
            engine.stream_lost(&*ctx.engine, device, reason);
        }
    }

    fn tick(&mut self, ctx: &mut Ctx) {
        if let Some(engine) = self.engine.as_mut() {
            engine.tick(ctx.engine);
        }
    }

    fn busy(&self) -> bool {
        self.engine.as_ref().is_some_and(|engine| !engine.is_idle())
    }
}

impl io::Streams for Streams {
    fn add_node(
        &mut self,
        device: &str,
        options: &StreamOptions,
        node: Box<dyn Node>,
    ) -> Result<NodeId, String> {
        Streams::add_node(self, device, options, node)
    }

    fn remove_node(&mut self, device: &str, id: NodeId) -> Result<(), String> {
        Streams::remove_node(self, device, id)
    }

    fn stream_of(&self, device: &str, id: NodeId) -> Option<&Stream> {
        Streams::stream_of(self, device, id)
    }
}

#[cfg(test)]
mod tests {
    use crate::modules;
    use crate::out::capture::Lines;
    use crate::serve::Server;
    use serde_json::{json, Value};
    use std::time::{Duration, Instant};

    fn find(lines: &[Value], id: u64) -> Option<&Value> {
        lines.iter().find(|l| l["id"] == id)
    }

    #[test]
    fn a_slot_runs_on_the_shared_stream_and_a_ping_waits_without_holding_up_the_rest() {
        let lines = Lines::default();
        let mut server = Server::new(lines.out(), modules::all());
        server.line(r#"{"id":1,"action":"fx.configure","args":{"deviceId":"null"}}"#);
        server.line(r#"{"id":2,"action":"fx.upsertSlot","args":{"slot":{"id":"a","name":"A","kind":"insert","inputs":[1],"outputs":[1],"chain":[{"id":"g","effect":"gain"}]}}}"#);
        server.line(r#"{"id":3,"action":"devices.streams"}"#);
        let seen = lines.take();
        assert_eq!(find(&seen, 1).unwrap()["result"], json!({}));
        assert_eq!(find(&seen, 2).unwrap()["result"], json!({}));
        assert_eq!(
            find(&seen, 3).unwrap()["result"]["streams"][0]["nodes"],
            1,
            "the processor is one node"
        );
        assert!(
            seen.iter()
                .any(|l| l["event"] == "fx.state" && l["state"] == "running"),
            "{seen:?}"
        );
        assert!(seen
            .iter()
            .any(|l| l["event"] == "process.busy" && l["busy"] == true));

        let asked = Instant::now();
        server.line(r#"{"id":4,"action":"fx.ping","args":{"slot":"a"}}"#);
        server.line(r#"{"id":5,"action":"devices.list"}"#);
        assert!(
            asked.elapsed() < Duration::from_millis(200),
            "{:?}",
            asked.elapsed()
        );
        let seen = lines.take();
        assert!(find(&seen, 4).is_none(), "the ping answers later");
        assert!(find(&seen, 5).unwrap()["result"]["devices"].is_array());

        // The null device loops nothing back: the capture comes back silent, on a tick.
        let ping = loop {
            assert!(
                asked.elapsed() < Duration::from_secs(4),
                "the ping never answered"
            );
            std::thread::sleep(Duration::from_millis(50));
            server.tick();
            if let Some(reply) = find(&lines.take(), 4) {
                break reply.clone();
            }
        };
        assert_eq!(ping["error"]["code"], "failed");
        assert!(
            ping["error"]["message"]
                .as_str()
                .unwrap()
                .contains("didn't come back"),
            "{ping}"
        );

        server.line(r#"{"id":6,"action":"fx.ping","args":{"slot":"nope"}}"#);
        server.line(r#"{"id":7,"action":"fx.ping","args":{}}"#);
        server.line(r#"{"id":8,"action":"fx.removeSlot","args":{"id":"a"}}"#);
        let seen = lines.take();
        assert_eq!(
            find(&seen, 6).unwrap()["error"]["code"],
            "failed",
            "answered at once"
        );
        assert_eq!(find(&seen, 7).unwrap()["error"]["code"], "bad_request");
        assert!(
            seen.iter()
                .any(|l| l["event"] == "process.busy" && l["busy"] == false),
            "no slot, no stream: {seen:?}"
        );
    }

    #[test]
    fn a_slot_on_the_practice_card_hears_its_band_and_runs_a_chain() {
        let lines = Lines::default();
        let mut server = Server::new(lines.out(), modules::all());
        server.line(r#"{"id":1,"action":"fx.configure","args":{"deviceId":"practice","bufferFrames":128}}"#);
        // Input 1 is the kick, input 4 the bass: a compressor and a plate, as a stereo send.
        server.line(r#"{"id":2,"action":"fx.upsertSlot","args":{"slot":{"id":"band","name":"Band","kind":"send","inputs":[1,4],"outputs":[1,2],"chain":[{"id":"c","effect":"bus-comp"},{"id":"p","effect":"plate"}]}}}"#);
        let seen = lines.take();
        assert_eq!(find(&seen, 1).unwrap()["result"], json!({}), "{seen:?}");
        assert_eq!(find(&seen, 2).unwrap()["result"], json!({}), "{seen:?}");

        let started = Instant::now();
        let status = loop {
            assert!(started.elapsed() < Duration::from_secs(3), "the band never reached the slot");
            std::thread::sleep(Duration::from_millis(100));
            server.tick();
            server.line(r#"{"id":3,"action":"fx.status"}"#);
            let status = find(&lines.take(), 3).unwrap()["result"].clone();
            if status["slots"][0]["peakIn"].as_f64().unwrap_or(0.0) > 0.0 {
                break status;
            }
        };
        assert_eq!(status["state"], "running", "{status}");
        assert_eq!(status["device"]["id"], "practice", "{status}");
        let slot = &status["slots"][0];
        assert_eq!(slot["active"], true, "{status}");
        assert_eq!(slot["problem"], Value::Null, "{status}");
        assert_eq!(slot["effects"].as_array().unwrap().len(), 2, "{status}");

        server.line(r#"{"id":4,"action":"fx.removeSlot","args":{"id":"band"}}"#);
        assert_eq!(find(&lines.take(), 4).unwrap()["result"], json!({}));
    }
}
