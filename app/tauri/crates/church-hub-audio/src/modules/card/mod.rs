//! `card.*`: a sound card's clock against this computer's, for when OBS plays the card by itself and slips as that
//! clock does (docs/obs-sync.md).
//! - `card.watch {deviceId, sampleRate?}` → `{run, aheadMs, lateMs}`: how far the card's own count of its sound has run
//!   ahead since the watch `run` began, null for its first seconds, and the latest its sound came since the last call.
//!   The first call starts the watch, each one keeps it going: it gives the card up to anyone who needs it
//!   (`Engine::add_guest`), and the next call begins another.
//! - `card.stop`.

mod clock_node;

use crate::protocol::{args, Failure};
use crate::registry::{Ctx, Module};
use audio_io::{NodeId, StreamOptions};
use clock_node::{Clock, ClockNode};
use serde::Deserialize;
use serde_json::{json, Value};

/// Nobody hears this stream: long periods, so it costs next to nothing.
const BUFFER_FRAMES: u32 = 1_024;

struct Watch {
    device: String,
    node: NodeId,
    clock: Clock,
}

#[derive(Default)]
pub struct Card {
    watch: Option<Watch>,
    runs: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct WatchArgs {
    device_id: String,
    #[serde(default)]
    sample_rate: Option<u32>,
}

impl Card {
    fn watch(&mut self, a: WatchArgs, ctx: &mut Ctx) -> Result<Value, Failure> {
        let runs = |w: &Watch| ctx.engine.runs_guest(&w.device, w.node);
        if !self
            .watch
            .as_ref()
            .is_some_and(|w| w.device == a.device_id && runs(w))
        {
            self.stop(ctx);
            let options = StreamOptions {
                sample_rate: a.sample_rate,
                buffer_frames: BUFFER_FRAMES,
                input: true,
                output: false,
                ..Default::default()
            };
            let (node, clock) = ClockNode::new();
            let node = ctx
                .engine
                .add_guest(&a.device_id, &options, Box::new(node))
                .map_err(Failure::failed)?;
            self.runs += 1;
            self.watch = Some(Watch {
                device: a.device_id,
                node,
                clock,
            });
        }
        let clock = self.watch.as_ref().map(|w| &w.clock);
        Ok(json!({
            "run": self.runs,
            "aheadMs": clock.and_then(Clock::ahead_ms),
            "lateMs": clock.map(Clock::take_late_ms),
        }))
    }

    fn stop(&mut self, ctx: &mut Ctx) {
        if let Some(Watch { device, node, .. }) = self.watch.take() {
            // The stream may be another by now: this one was closed for someone else, or lost.
            if ctx.engine.runs_guest(&device, node) {
                let _ = ctx.engine.remove_node(&device, node);
            }
        }
    }
}

impl Module for Card {
    fn namespace(&self) -> &'static str {
        "card"
    }

    fn handle(&mut self, action: &str, raw: Value, ctx: &mut Ctx) -> Result<Value, Failure> {
        match action {
            "watch" => self.watch(args(raw)?, ctx),
            "stop" => {
                self.stop(ctx);
                Ok(json!({}))
            }
            _ => Err(Failure::unknown_action(&format!("card.{action}"))),
        }
    }
}
