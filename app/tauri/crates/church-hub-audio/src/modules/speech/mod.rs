//! `speech.*`: the sound of Live Translation, one session at a time. What the microphone hears goes to the server for
//! the translation engines; what they say comes back and is played.
//! - `speech.start {inputDeviceId?, outputDeviceId?, plays?}`: listens on the first input of a card, and with `plays`
//!   opens the card the translation is heard on. No card named: the one the computer uses by default. It joins a card
//!   another module runs, at the rate it runs. Returns `{inputDeviceId, outputDeviceId}` (null when nothing plays).
//! - event `speech.heard {data}`: 40 ms of the microphone, base64 of 16-bit samples, mono, 16 kHz.
//! - `speech.say {data}`: plays more of the translation after what is still being said; base64 of 16-bit samples,
//!   mono, 24 kHz.
//! - `speech.stop`: stops both, cutting what was still being said.
//! - event `speech.ended {reason}`: it stopped by itself: `streamLost` (a card went) or `failed` (its thread died).

mod ear;
mod voice;
mod worker;

use crate::protocol::{args, Failure};
use crate::registry::{Ctx, Module};
use audio_io::{DeviceInfo, Feed, Node, NodeId, StreamInfo, StreamOptions, Tap, TapSource};
use base64::Engine as _;
use ear::Ear;
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::mpsc::{channel, Sender};
use std::thread::JoinHandle;
use voice::Voice;
use worker::Worker;

/// Speech has no use for a mixer's short blocks: about 10 ms, where the card takes it.
const BUFFER_FRAMES: u32 = 512;
/// What a tap or a feed holds between the audio thread and the worker: a second at the fastest rate a card runs at.
const RING_FRAMES: usize = 192_000;

struct Session {
    /// The microphone's tap, and the feed the translation is heard through.
    nodes: Vec<(String, NodeId)>,
    said: Sender<Vec<i16>>,
    worker: JoinHandle<()>,
}

impl Session {
    fn end(self, ctx: &mut Ctx) {
        // The card that went took its node with it.
        for (device, node) in &self.nodes {
            let _ = ctx.engine.remove_node(device, *node);
        }
        drop(self.said);
        if self.worker.join().is_err() {
            crate::log!(Error, "live translation's sound thread panicked");
        }
    }
}

#[derive(Default)]
pub struct Speech {
    session: Option<Session>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase", default, deny_unknown_fields)]
struct StartArgs {
    input_device_id: Option<String>,
    output_device_id: Option<String>,
    plays: bool,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct SayArgs {
    data: String,
}

impl Speech {
    fn start(&mut self, a: StartArgs, ctx: &mut Ctx) -> Result<Value, Failure> {
        if self.session.is_some() {
            return Err(Failure::failed("Live translation already listens"));
        }
        let input = a
            .input_device_id
            .or_else(|| default_card(|d| d.default_input))
            .ok_or_else(|| Failure::failed("This computer has no microphone"))?;
        let output = if a.plays {
            let card = a
                .output_device_id
                .or_else(|| default_card(|d| d.default_output))
                .ok_or_else(|| Failure::failed("This computer has no speakers"))?;
            Some(card)
        } else {
            None
        };

        let mut nodes = Vec::new();
        let (said, received) = channel();
        let started =
            open_cards(&input, output.as_deref(), &mut nodes, ctx).and_then(|(ear, voice)| {
                let worker = Worker {
                    ear,
                    voice,
                    said: received,
                    out: ctx.out.clone(),
                };
                std::thread::Builder::new()
                    .name("speech".into())
                    .spawn(move || worker.run())
                    .map_err(|e| Failure::failed(format!("No speech thread: {e}")))
            });
        let worker = started.inspect_err(|_| {
            for (device, node) in &nodes {
                let _ = ctx.engine.remove_node(device, *node);
            }
        })?;
        self.session = Some(Session {
            nodes,
            said,
            worker,
        });
        Ok(json!({ "inputDeviceId": input, "outputDeviceId": output }))
    }

    fn say(&self, a: SayArgs) -> Result<Value, Failure> {
        let session = self
            .session
            .as_ref()
            .ok_or_else(|| Failure::failed("Live translation isn't running"))?;
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(a.data)
            .map_err(|e| Failure::bad_request(format!("`data` isn't base64: {e}")))?;
        let (samples, rest) = bytes.as_chunks::<2>();
        if !rest.is_empty() {
            return Err(Failure::bad_request("`data` ends inside a sample"));
        }
        // A worker that died is reported by `tick`.
        let _ = session
            .said
            .send(samples.iter().map(|s| i16::from_le_bytes(*s)).collect());
        Ok(json!({}))
    }

    fn ended(&mut self, reason: &str, ctx: &mut Ctx) {
        if let Some(session) = self.session.take() {
            session.end(ctx);
            ctx.out.event("speech.ended", json!({ "reason": reason }));
        }
    }
}

/// The card the computer uses by default now. ASIO only names its first driver.
fn default_card(is_default: impl Fn(&DeviceInfo) -> bool) -> Option<String> {
    audio_io::list_devices(true)
        .into_iter()
        .find(|d| d.host != "ASIO" && is_default(d))
        .map(|d| d.id)
}

/// Puts the tap and the feed on their cards; `nodes` holds what it added, also when it fails.
fn open_cards(
    input: &str,
    output: Option<&str>,
    nodes: &mut Vec<(String, NodeId)>,
    ctx: &mut Ctx,
) -> Result<(Ear, Option<Voice>), Failure> {
    let one_card = output == Some(input);
    // The resampler takes two sides: the microphone on both.
    let (tap, reader) = Tap::new(vec![0, 0], TapSource::Input, RING_FRAMES);
    let mic = add_node(input, (true, one_card), Box::new(tap), nodes, ctx)?;
    if mic.input_channels == 0 {
        return Err(Failure::failed(format!(
            "{} is open for playing only",
            mic.device_name
        )));
    }
    let ear = Ear::new(reader, mic.sample_rate);
    let Some(output) = output else {
        return Ok((ear, None));
    };
    let (feed, writer) = Feed::new(vec![0, 1], RING_FRAMES);
    let speakers = add_node(output, (one_card, true), Box::new(feed), nodes, ctx)?;
    if speakers.output_channels == 0 {
        return Err(Failure::failed(format!(
            "{} is open for recording only",
            speakers.device_name
        )));
    }
    Ok((ear, Some(Voice::new(writer, speakers.sample_rate))))
}

fn add_node(
    device: &str,
    (input, output): (bool, bool),
    node: Box<dyn Node>,
    nodes: &mut Vec<(String, NodeId)>,
    ctx: &mut Ctx,
) -> Result<StreamInfo, Failure> {
    let options = StreamOptions {
        buffer_frames: BUFFER_FRAMES,
        input,
        output,
        ..Default::default()
    };
    let id = ctx
        .engine
        .add_node(device, &options, node)
        .map_err(Failure::failed)?;
    nodes.push((device.into(), id));
    let stream = ctx.engine.stream(device).expect("opened by add_node");
    Ok(stream.info.clone())
}

impl Module for Speech {
    fn namespace(&self) -> &'static str {
        "speech"
    }

    fn handle(&mut self, action: &str, raw: Value, ctx: &mut Ctx) -> Result<Value, Failure> {
        match action {
            "start" => self.start(args(raw)?, ctx),
            "say" => self.say(args(raw)?),
            "stop" => {
                if let Some(session) = self.session.take() {
                    session.end(ctx);
                }
                Ok(json!({}))
            }
            _ => Err(Failure::unknown_action(&format!("speech.{action}"))),
        }
    }

    fn stream_lost(&mut self, device: &str, _reason: &str, ctx: &mut Ctx) {
        let ours = |s: &Session| s.nodes.iter().any(|(card, _)| card == device);
        if self.session.as_ref().is_some_and(ours) {
            self.ended("streamLost", ctx);
        }
    }

    fn tick(&mut self, ctx: &mut Ctx) {
        if self
            .session
            .as_ref()
            .is_some_and(|s| s.worker.is_finished())
        {
            self.ended("failed", ctx);
        }
    }
}

#[cfg(test)]
mod tests;
