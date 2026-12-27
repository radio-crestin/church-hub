//! `monitor.*`: a mix from the console, live as Opus, for phones and computers to hear. The console sends the mix
//! to the computer on one or two USB channels; a monitor taps them, and its worker thread (never the audio
//! thread) encodes 10 ms Opus packets and sends each as an event. The server starts one while someone listens.
//! - `monitor.start {deviceId, channels, bitrate?, sampleRate?}`: `channels` are the device's input channels,
//!   1-based (1 or 2). It joins the card's stream at the rate it runs (a recording's), or opens it at `sampleRate`
//!   (the console's card rate; else the card's default), never forcing a rate a recording would then be refused
//!   for; the worker resamples to Opus's 48 kHz. Returns `{id, sampleRate, channels, frame}` (the stream's: 48 kHz;
//!   frame: samples per channel in a packet).
//! - event `monitor.packet {id, data}`: one Opus packet, base64.
//! - event `monitor.ended {id, reason}`: it stopped by itself: `streamLost` (the device went, and the monitor with
//!   it), `sourceStopped` (the broadcast mix it played stopped, or its part of it is gone), or `encoderFailed` (its worker panicked;
//!   `monitor.stop` still removes its tap).
//! - `monitor.start {source: "broadcast", node?, bitrate?}`: the broadcast mix's monitor point instead (the
//!   livestream's own mix, or what is soloed on it), in stereo, while it runs; it ends with `sourceStopped` when the
//!   mix stops. With `node` (`{kind: "channel"|"group"|"fx", index}`), that part of it alone, whatever is soloed: a
//!   group or an effects bus as it goes into the master, a channel after its inserts, before its fader and mute,
//!   panned. It follows the part by name through a new setup, and ends when it is gone.
//! - `monitor.stop {id}`; `monitor.list`.
//!
//! Debugging only: with `CHURCH_HUB_MONITOR_RECORD=<folder>`, each monitor also writes what its encoder was fed to
//! `<folder>/monitor-<id>-input.wav` (24-bit, from the worker thread), to compare with what a listener played
//! (`scripts/monitor-compare.py`, docs/monitor-audio.md). Nothing limits its size (about 8 MB a minute in stereo):
//! never set it on a church's computer.

mod encoder;
mod input;
mod packetizer;
mod resampler;
mod worker;

use crate::modules::broadcast::node::Node;
use crate::protocol::{args, Failure};
use crate::registry::{Ctx, Module};
use audio_io::{NodeId, StreamOptions, Tap, TapSource, WavWriter};
use encoder::{FRAME, SAMPLE_RATE};
use input::Input;
use packetizer::Packetizer;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use worker::Worker;

struct Running {
    /// The card and the tap on it; none for the broadcast mix.
    tap: Option<(String, NodeId)>,
    stop: Arc<AtomicBool>,
}

#[derive(Default)]
pub struct Monitor {
    running: BTreeMap<u64, Running>,
    next_id: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct StartArgs {
    #[serde(default)]
    source: Option<SourceKind>,
    /// The part of the broadcast mix to hear alone.
    #[serde(default)]
    node: Option<Node>,
    #[serde(default)]
    device_id: Option<String>,
    #[serde(default)]
    channels: Vec<usize>,
    #[serde(default)]
    bitrate: Option<i32>,
    #[serde(default)]
    sample_rate: Option<u32>,
}

#[derive(Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
enum SourceKind {
    Card,
    Broadcast,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct StopArgs {
    id: u64,
}

/// The input recording in `folder` (`CHURCH_HUB_MONITOR_RECORD`), or None (no folder, or the file can't be made:
/// logged).
fn input_recording(folder: Option<PathBuf>, id: u64, width: usize) -> Option<WavWriter> {
    let folder = folder?;
    let path = folder.join(format!("monitor-{id}-input.wav"));
    match std::fs::create_dir_all(&folder)
        .and_then(|()| WavWriter::create(&path, width as u16, SAMPLE_RATE))
    {
        Ok(wav) => {
            log::info!("monitor {id}: recording its input to {}", path.display());
            Some(wav)
        }
        Err(e) => {
            log::warn!("monitor {id}: can't record to {}: {e}", path.display());
            None
        }
    }
}

impl Monitor {
    fn start(&mut self, a: StartArgs, ctx: &mut Ctx) -> Result<Value, Failure> {
        let broadcast = a.source == Some(SourceKind::Broadcast);
        let width = if broadcast { 2 } else { a.channels.len() };
        if !broadcast && (a.channels.is_empty() || a.channels.len() > 2 || a.channels.contains(&0))
        {
            return Err(Failure::bad_request(
                "`channels` are the mix's 1 or 2 input channels, 1-based",
            ));
        }
        if a.node.is_some() && !broadcast {
            return Err(Failure::bad_request(
                "`node` is a part of the broadcast mix: it goes with `source: \"broadcast\"`",
            ));
        }
        let bitrate = a
            .bitrate
            .unwrap_or(if width == 2 { 160_000 } else { 96_000 });
        if !(16_000..=256_000).contains(&bitrate) {
            return Err(Failure::bad_request(
                "`bitrate` is 16000-256000 bits per second",
            ));
        }
        let packets = Packetizer::new(width, bitrate).map_err(Failure::failed)?;
        let (input, rate, tap) = if broadcast {
            let feed = crate::modules::broadcast::monitor_source::monitor_reader(a.node)?;
            let rate = feed.rate;
            (Input::Broadcast(feed), rate, None)
        } else {
            let (reader, rate, tap) = Self::tap_card(&a, ctx)?;
            (Input::Card(reader), rate, Some(tap))
        };
        self.next_id += 1;
        let id = self.next_id;
        let stop = Arc::new(AtomicBool::new(false));
        let worker = Worker {
            id,
            input,
            width,
            rate,
            packets,
            stop: stop.clone(),
            out: ctx.out.clone(),
        };
        if let Err(e) = std::thread::Builder::new()
            .name("monitor".into())
            .spawn(move || worker.run())
        {
            if let Some((device, node)) = &tap {
                let _ = ctx.engine.remove_node(device, *node);
            }
            return Err(Failure::failed(format!("No monitor thread: {e}")));
        }
        self.running.insert(id, Running { tap, stop });
        Ok(json!({ "id": id, "sampleRate": SAMPLE_RATE, "channels": width, "frame": FRAME }))
    }

    /// A tap on the card's mix channels: it joins the card's stream at the rate it runs (a recording's), or opens
    /// it at `sampleRate`, never forcing a rate a recording would then be refused for.
    fn tap_card(
        a: &StartArgs,
        ctx: &mut Ctx,
    ) -> Result<(audio_io::TapReader, u32, (String, NodeId)), Failure> {
        let device = a
            .device_id
            .clone()
            .ok_or_else(|| Failure::bad_request("`deviceId` names the card"))?;
        let options = StreamOptions {
            sample_rate: a.sample_rate,
            input: true,
            output: false,
            ..Default::default()
        };
        // The stream may already run (a recording on the same card): its rate is the one that counts.
        let rate_now = ctx.engine.rate(&device);
        let ring = rate_now
            .or(a.sample_rate)
            .unwrap_or(SAMPLE_RATE)
            .max(SAMPLE_RATE) as usize;
        let indexes: Vec<usize> = a.channels.iter().map(|c| c - 1).collect();
        let (tap, reader) = Tap::new(indexes, TapSource::Input, ring);
        let node = ctx
            .engine
            .add_node(&device, &options, Box::new(tap))
            .map_err(Failure::failed)?;
        let stream = ctx.engine.stream_of(&device, node);
        let info = &stream.expect("opened by add_node").info;
        let card_rate = info.sample_rate;
        let inputs = info.input_channels as usize;
        let refusal = a.channels.iter().find(|c| **c > inputs).map(|beyond| {
            format!("{device} has {inputs} inputs: channel {beyond} isn't one of them")
        });
        if let Some(message) = refusal {
            let _ = ctx.engine.remove_node(&device, node);
            return Err(Failure::failed(message));
        }
        Ok((reader, card_rate, (device, node)))
    }

    fn stop(&mut self, id: u64, ctx: &mut Ctx) -> Result<Value, Failure> {
        let run = self
            .running
            .remove(&id)
            .ok_or_else(|| Failure::failed(format!("No monitor {id}")))?;
        run.stop.store(true, Ordering::Relaxed);
        // The stream may be gone already (stream_lost): its node went with it.
        if let Some((device, node)) = &run.tap {
            let _ = ctx.engine.remove_node(device, *node);
        }
        Ok(json!({ "id": id }))
    }
}

impl Module for Monitor {
    fn namespace(&self) -> &'static str {
        "monitor"
    }

    fn handle(&mut self, action: &str, raw: Value, ctx: &mut Ctx) -> Result<Value, Failure> {
        match action {
            "start" => self.start(args(raw)?, ctx),
            "stop" => {
                let StopArgs { id } = args(raw)?;
                self.stop(id, ctx)
            }
            "list" => Ok(json!({
                "monitors": self.running.iter().map(|(id, r)| json!({ "id": id, "deviceId": r.tap.as_ref().map(|(d, _)| d) })).collect::<Vec<_>>(),
            })),
            _ => Err(Failure::unknown_action(&format!("monitor.{action}"))),
        }
    }

    fn stream_lost(&mut self, device: &str, _reason: &str, ctx: &mut Ctx) {
        let lost: Vec<u64> = self
            .running
            .iter()
            .filter(|(_, r)| {
                let tap = r.tap.as_ref().filter(|(on, _)| on == device);
                tap.is_some_and(|(_, node)| !ctx.engine.runs(device, *node))
            })
            .map(|(id, _)| *id)
            .collect();
        for id in lost {
            if let Some(run) = self.running.remove(&id) {
                run.stop.store(true, Ordering::Relaxed);
            }
            ctx.out
                .event("monitor.ended", json!({ "id": id, "reason": "streamLost" }));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::engine::Engine;
    use crate::out::capture::Lines;
    use crate::serve::{reply_to as request, Server};
    use base64::Engine as _;
    use std::time::Duration;

    #[test]
    fn a_monitor_on_the_null_device_sends_packets_until_stopped() {
        let (mut engine, lines) = (Engine::default(), Lines::default());
        let out = lines.out();
        let mut monitor = Monitor::default();
        let mut ctx = Ctx::for_request(&mut engine, &out, json!(1));
        let started = monitor
            .handle(
                "start",
                json!({ "deviceId": "null", "channels": [1, 2] }),
                &mut ctx,
            )
            .unwrap();
        assert_eq!(started["sampleRate"], json!(48_000));
        assert_eq!(started["channels"], json!(2));
        std::thread::sleep(Duration::from_millis(300));
        let mut ctx = Ctx::for_request(&mut engine, &out, json!(2));
        monitor
            .handle("stop", json!({ "id": started["id"] }), &mut ctx)
            .unwrap();
        assert!(engine.is_idle());
        let packets: Vec<Value> = lines
            .take()
            .into_iter()
            .filter(|l| l["event"] == "monitor.packet")
            .collect();
        assert!(packets.len() >= 10, "{} packets in 300 ms", packets.len());
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(packets[0]["data"].as_str().unwrap())
            .unwrap();
        // An Opus packet's TOC byte: config 0-31 in its top five bits; CELT fullband 10 ms is 30 or 31.
        assert!(
            !bytes.is_empty() && bytes[0] >> 3 >= 28,
            "TOC {:#x}",
            bytes[0]
        );
        std::thread::sleep(Duration::from_millis(50));
        lines.take();
        std::thread::sleep(Duration::from_millis(50));
        assert!(lines.take().is_empty(), "nothing after stop");
    }

    #[test]
    fn refuses_what_it_cannot_monitor() {
        let (mut engine, lines) = (Engine::default(), Lines::default());
        let out = lines.out();
        let mut monitor = Monitor::default();
        let mut ctx = Ctx::for_request(&mut engine, &out, json!(1));
        let three = monitor.handle(
            "start",
            json!({ "deviceId": "null", "channels": [1, 2, 3] }),
            &mut ctx,
        );
        assert_eq!(three.unwrap_err().code, "bad_request");
        let beyond = monitor.handle(
            "start",
            json!({ "deviceId": "null", "channels": [99] }),
            &mut ctx,
        );
        assert!(beyond.unwrap_err().message.contains("inputs"));
        assert!(ctx.engine.is_idle());
    }

    fn packets_in(lines: &Lines, wait: Duration) -> usize {
        std::thread::sleep(wait);
        lines
            .take()
            .into_iter()
            .filter(|l| l["event"] == "monitor.packet")
            .count()
    }

    #[test]
    fn a_monitor_joins_a_44_1_khz_recording_and_still_sends_48_khz_opus() {
        let lines = Lines::default();
        let mut server = Server::new(lines.out(), crate::modules::all());
        let dir = std::env::temp_dir().join(format!("monitor-joins-{}", std::process::id()));
        let recording = request(
            &mut server,
            &lines,
            "record.start",
            json!({ "id": "r1", "deviceId": "practice", "sampleRate": 44_100, "levelsMs": 0,
                    "tracks": [{ "input": 0, "path": dir.join("1.wav") }] }),
        );
        assert_eq!(recording["result"]["sampleRate"], 44_100, "{recording}");
        let monitor = request(
            &mut server,
            &lines,
            "monitor.start",
            json!({ "deviceId": "practice", "channels": [1, 2] }),
        );
        assert_eq!(monitor["result"]["sampleRate"], 48_000, "{monitor}");
        // 100 packets a second: about 30 in 300 ms, as at 48 kHz.
        let sent = packets_in(&lines, Duration::from_millis(300));
        assert!((20..=40).contains(&sent), "{sent} packets in 300 ms");
        request(
            &mut server,
            &lines,
            "monitor.stop",
            json!({ "id": monitor["result"]["id"] }),
        );
        let stopped = request(&mut server, &lines, "record.stop", json!({ "id": "r1" }));
        assert!(
            stopped["result"]["frames"].as_u64().unwrap() > 0,
            "{stopped}"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_monitor_opened_first_at_the_cards_rate_leaves_a_recording_free_to_start() {
        let lines = Lines::default();
        let mut server = Server::new(lines.out(), crate::modules::all());
        let dir = std::env::temp_dir().join(format!("monitor-first-{}", std::process::id()));
        let monitor = request(
            &mut server,
            &lines,
            "monitor.start",
            json!({ "deviceId": "practice", "channels": [1], "sampleRate": 96_000 }),
        );
        assert_eq!(monitor["result"]["sampleRate"], 48_000, "{monitor}");
        let recording = request(
            &mut server,
            &lines,
            "record.start",
            json!({ "id": "r2", "deviceId": "practice", "sampleRate": 96_000, "levelsMs": 0,
                    "tracks": [{ "input": 0, "path": dir.join("1.wav") }] }),
        );
        assert_eq!(recording["result"]["sampleRate"], 96_000, "{recording}");
        let sent = packets_in(&lines, Duration::from_millis(300));
        assert!((20..=40).contains(&sent), "{sent} packets in 300 ms");
        request(&mut server, &lines, "record.stop", json!({ "id": "r2" }));
        request(
            &mut server,
            &lines,
            "monitor.stop",
            json!({ "id": monitor["result"]["id"] }),
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn an_input_recording_holds_what_was_written() {
        assert!(input_recording(None, 1, 2).is_none());
        let folder = std::env::temp_dir().join(format!("monitor-record-{}", std::process::id()));
        let mut wav = input_recording(Some(folder.clone()), 7, 2).expect("made");
        wav.write(&[0.5, -0.5].repeat(480)).unwrap();
        wav.finish().unwrap();
        let read = audio_io::WavReader::open(&folder.join("monitor-7-input.wav")).unwrap();
        assert_eq!(
            (read.channels(), read.sample_rate(), read.frames()),
            (2, SAMPLE_RATE, 480)
        );
        std::fs::remove_dir_all(folder).unwrap();
    }
}
