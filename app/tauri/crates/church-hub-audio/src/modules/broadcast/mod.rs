//! `broadcast.*`: the livestream's own mix (CH-299), made from the console's card inputs on this computer, and those
//! of other cards beside it, independent of the hall's mix. The server owns the setup and sends it whole (`start`, `apply`); the engine
//! keeps nothing across restarts.
//!
//! The audio callback only copies the card's inputs into a tap (a recording's routing and timing are untouched:
//! it joins the stream that runs, or opens it as a recording would). The mix runs on its own thread in 10 ms
//! blocks (`run`), the loudness on another (`measure`), and the output to OBS or the relay on a third (`output`).
//! The card `start` names is the master: it paces the mix, which stops with it. The extra cards (`cards`) come and go.
//! docs/audio-process.md lists the actions and events; docs/broadcast-mix.md explains the feature.

mod args;
mod build;
mod cards;
mod config;
mod detect;
mod diff;
mod graph;
mod layout;
mod measure;
mod model;
pub mod monitor_source;
pub mod node;
mod offline;
mod output;
mod profile;
mod run;
mod status;

use crate::protocol::{args, Failure};
use crate::registry::{Ctx, Module};
use args::*;
use audio_io::{NodeId, StreamOptions, Tap, TapSource};
use cards::Cards;
use config::BroadcastConfig;
use graph::probe::Probe;
use graph::Graph;
use layout::Layout;
use model::Model;
use node::{Node, ProbePoint, Stage};
use run::commands::{Command, Garbage};
use run::inputs::Inputs;
use run::mix_thread::{self, MixThread, BLOCK};
use run::shared::Shared;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::mpsc::{self, Receiver};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

/// The probe key the loudness meter reads (the master after its limiter).
const LOUDNESS_PROBE: u64 = 0;
/// The tap's width on a card the device list doesn't show (the practice mixer's).
const UNLISTED_CARD_INPUTS: usize = 32;

struct Running {
    device: String,
    tap: NodeId,
    rate: u32,
    inputs: usize,
    /// The tap's columns: the master's part of every block.
    width: usize,
    cards: Cards,
    shared: Arc<Shared>,
    model: Arc<Mutex<Model>>,
    garbage: Receiver<Garbage>,
    next_probe: u64,
    started: Instant,
    ffmpeg: Option<PathBuf>,
    output: Option<output::Output>,
    /// The backup held on air by hand (kept across output restarts).
    hand: bool,
    detection: Option<detect::Detection>,
    /// The microphones' quiet levels the detection learned, handed to the next one.
    quiet: detect::QuietLevels,
}

#[derive(Default)]
pub struct Broadcast {
    running: Option<Running>,
    /// A render runs (one at a time, with or without the live mix).
    rendering: Arc<AtomicBool>,
}

impl Broadcast {
    fn start(&mut self, a: StartArgs, ctx: &mut Ctx) -> Result<Value, Failure> {
        a.config.validate().map_err(Failure::bad_request)?;
        // Where the server installed the voice isolator's model and ONNX Runtime, if it did.
        church_hub_hostfx::fx::voice_isolator::model::set_paths(
            a.model_path.clone(),
            a.ort_lib_path.clone(),
        );
        if self.running.is_some() {
            let (config, cards) = (a.config, a.cards);
            return self.apply(ApplyArgs { config, cards }, ctx);
        }
        let extra = a.cards.unwrap_or_default();
        cards::check(&a.config, Some(&a.device_id), &extra).map_err(Failure::bad_request)?;
        let options = StreamOptions {
            sample_rate: a.sample_rate,
            input: true,
            output: false,
            buffer_frames: a
                .buffer_frames
                .unwrap_or(StreamOptions::default().buffer_frames),
            ..Default::default()
        };
        // The tap takes every input; its ring holds a second of them (the mix thread reads it every few ms).
        let open_now = ctx.engine.stream(&a.device_id, &options);
        let (rate_guess, width) = match open_now.map(|s| &s.info) {
            Some(info) => (info.sample_rate, info.input_channels as usize),
            // Not open yet: the listed card's inputs, or (the practice card, not listed) as many as a console's
            // card has; inputs past the card's own read as silence, and opening fails on an unknown device.
            None => {
                let info = audio_io::find_device_info(&a.device_id);
                let rate = ctx
                    .engine
                    .rate(&a.device_id)
                    .or(a.sample_rate)
                    .or(info.as_ref().and_then(|i| i.default_sample_rate))
                    .unwrap_or(48_000);
                (
                    rate,
                    info.map_or(UNLISTED_CARD_INPUTS, |i| i.inputs as usize),
                )
            }
        };
        let width = width.max(1);
        let (tap, mut reader) = Tap::new(
            (0..width).collect(),
            TapSource::Input,
            rate_guess.max(48_000) as usize,
        );
        let node = ctx
            .engine
            .add_node(&a.device_id, &options, Box::new(tap))
            .map_err(Failure::failed)?;
        let info = ctx
            .engine
            .stream_of(&a.device_id, node)
            .expect("opened by add_node")
            .info
            .clone();
        let rate = info.sample_rate;
        let inputs = width.min(info.input_channels as usize);
        let (commands, receive) = mpsc::channel();
        let mut cards = Cards::new(a.device_id.clone(), rate, commands.clone());
        let layout = Layout::new(&a.config, width, &cards.take_on(&extra, ctx));
        let refused = beyond(&a.config, inputs)
            .map(|e| format!("{} {e}", a.device_id))
            .or_else(|| cards.refuse(&a.config, &layout));
        let built = match refused {
            Some(e) => Err(e),
            None => Graph::build(&a.config, &layout, rate as f32, BLOCK),
        };
        let mut graph = match built {
            Ok(graph) => Box::new(graph),
            Err(e) => {
                cards.close(ctx);
                let _ = ctx.engine.remove_node(&a.device_id, node);
                return Err(Failure::failed(e));
            }
        };
        if !extra.is_empty() {
            // What came while the extra cards opened is old by now.
            reader.read_into(&mut Vec::new());
        }
        let shared = Arc::new(Shared::default());
        let (garbage_out, garbage) = mpsc::channel();
        let (probe, loudness) = Probe::new(
            LOUDNESS_PROBE,
            ProbePoint {
                node: Node::Master,
                stage: Stage::Output,
            },
            rate,
            1.0,
        );
        let _ = graph.add_probe(probe);
        let mut model = Model {
            config: a.config,
            inserts: graph.inserts(),
            layout: layout.clone(),
            building: None,
            latency: Arc::new(AtomicUsize::new(graph.latency())),
            opens: Vec::new(),
            console: BTreeMap::new(),
            scene: None,
            manual: None,
            mode: config::Mode::Quiet,
            mode_since: Instant::now(),
            active: None,
            playing: None,
            solo: Vec::new(),
            solo_afl: false,
            generation: 0,
            commands,
            out: ctx.out.clone(),
        };
        model.resolve_profile(true);
        for c in 0..model.config.channels.len() {
            let open = model.should_open(c);
            model.opens.push(open);
            graph.jump_open(c, open);
        }
        let latency_ms = model.latency_frames() as f64 * 1000.0 / rate as f64;
        let started = measure::loudness::spawn(loudness, rate, shared.clone()).and_then(|()| {
            mix_thread::spawn(MixThread {
                graph,
                reader,
                inputs: Inputs::new(layout),
                commands: receive,
                garbage: garbage_out,
                shared: shared.clone(),
                out: ctx.out.clone(),
            })
        });
        if let Err(e) = started {
            shared.stop.store(true, Ordering::Relaxed);
            cards.close(ctx);
            let _ = ctx.engine.remove_node(&a.device_id, node);
            return Err(Failure::failed(e));
        }
        model.event("start", format!("Started on {} at {rate} Hz", a.device_id));
        self.running = Some(Running {
            device: a.device_id,
            tap: node,
            rate,
            inputs,
            width,
            cards,
            shared,
            model: Arc::new(Mutex::new(model)),
            garbage,
            next_probe: LOUDNESS_PROBE + 1,
            started: Instant::now(),
            ffmpeg: a.ffmpeg_path,
            output: None,
            hand: false,
            detection: None,
            quiet: detect::QuietLevels::default(),
        });
        ctx.out.event(
            "broadcast.state",
            json!({ "running": true, "problem": null }),
        );
        let run = self.running.as_ref().expect("just started");
        monitor_source::publish(monitor_source::Source {
            model: run.model.clone(),
            shared: run.shared.clone(),
            rate,
        });
        self.start_output(ctx);
        self.start_detection();
        if !extra.is_empty() {
            self.say_cards(true, ctx);
        }
        Ok(json!({ "sampleRate": rate, "inputs": inputs, "latencyMs": latency_ms }))
    }

    fn stop(&mut self, ctx: &mut Ctx, problem: Option<&str>) {
        self.stop_output(ctx);
        self.stop_detection();
        let Some(mut run) = self.running.take() else {
            return;
        };
        run.shared.stop.store(true, Ordering::Relaxed);
        monitor_source::withdraw(&run.shared);
        // The stream may be gone already (stream_lost): the node went with it.
        let _ = ctx.engine.remove_node(&run.device, run.tap);
        run.cards.close(ctx);
        let model = run.model.lock().expect("model lock");
        model.event(
            "stop",
            problem.map_or("Stopped".into(), |p| format!("Stopped: {p}")),
        );
        ctx.out.event(
            "broadcast.state",
            json!({ "running": false, "problem": problem }),
        );
    }

    fn running(&mut self) -> Result<&mut Running, Failure> {
        self.running
            .as_mut()
            .ok_or_else(|| Failure::failed("The broadcast mix isn't running"))
    }

    /// The cards' state, to whoever watches: when any changed, or `always`.
    fn say_cards(&mut self, always: bool, ctx: &mut Ctx) {
        let Some(run) = self.running.as_mut() else {
            return;
        };
        let model = run.model.lock().expect("model lock");
        if run.cards.say_news(&model) || always {
            let rows = run.cards.rows(&model, ctx.engine, run.inputs);
            ctx.out.event("broadcast.state", json!({ "cards": rows }));
        }
    }

    fn apply(&mut self, a: ApplyArgs, ctx: &mut Ctx) -> Result<Value, Failure> {
        a.config.validate().map_err(Failure::bad_request)?;
        let run = self.running()?;
        if let Some(cards) = &a.cards {
            cards::check(&a.config, Some(&run.device), cards).map_err(Failure::bad_request)?;
        }
        if let Some(e) = beyond(&a.config, run.inputs) {
            return Err(Failure::failed(format!("The card {e}")));
        }
        let keys = match &a.cards {
            Some(cards) => run.cards.take_on(cards, ctx),
            None => run.model.lock().expect("model lock").newest_layout().keys(),
        };
        cards::within(&a.config, keys.len()).map_err(Failure::bad_request)?;
        let layout = Layout::new(&a.config, run.width, &keys);
        let mut model = run.model.lock().expect("model lock");
        if let Some(e) = run.cards.refuse(&a.config, &layout) {
            run.cards.tidy(ctx, &model);
            return Err(Failure::failed(e));
        }
        let output = (&a.config.output, a.config.target_lufs);
        let output_changed = output != (&model.config.output, model.config.target_lufs);
        let next_output = (a.config.output.clone(), a.config.target_lufs);
        let detect_changed = a.config.detect != model.config.detect
            || listened(&a.config) != listened(&model.config);
        let next_detect = detect_changed.then(|| a.config.clone());
        if diff::structural(&model.config, &a.config) || layout != model.layout {
            drop(model);
            let responder = ctx.defer(Duration::from_secs(30));
            let model = run.model.clone();
            build::spawn(model, a.config, layout, run.rate, BLOCK, responder);
            if output_changed {
                self.restart_output(ctx, next_output);
            }
            if let Some(next) = next_detect {
                self.restart_detection(&next);
            }
            return Ok(Value::Null);
        }
        diff::apply_values(&mut model, a.config);
        model.resolve_profile(true);
        model.sync_opens(false);
        let latency_ms = model.latency_frames() as f64 * 1000.0 / run.rate as f64;
        drop(model);
        if output_changed {
            self.restart_output(ctx, next_output);
        }
        if let Some(next) = next_detect {
            self.restart_detection(&next);
        }
        Ok(json!({ "latencyMs": latency_ms, "rebuilt": false }))
    }

    /// Starts the feed when there is somewhere to send the mix: a target and a port.
    fn start_output(&mut self, ctx: &mut Ctx) {
        let Some(run) = self.running.as_ref() else {
            return;
        };
        let model = run.model.lock().expect("model lock");
        let (config, target_lufs) = (model.config.output.clone(), model.config.target_lufs);
        let (latency, out) = (model.latency.clone(), model.out.clone());
        drop(model);
        let wanted = config.target != config::Target::None && config.port != 0;
        if !wanted {
            return;
        }
        let start = output::Start {
            device: &run.device,
            rate: run.rate,
            config: &config,
            target_lufs,
            ffmpeg: run.ffmpeg.clone(),
            hand: run.hand,
            latency,
            out,
        };
        let started = output::Output::start(ctx, start);
        let run = self.running.as_mut().expect("checked above");
        let model = run.model.lock().expect("model lock");
        match started {
            Ok((output, queue)) => {
                let _ = model.commands.send(Command::Output(Some(queue)));
                model.event("output", format!("Feeding the mix on port {}", config.port));
                drop(model);
                run.output = Some(output);
            }
            Err(e) => {
                log::error!("broadcast: no output: {e}");
                model.event("error", format!("The output didn't start: {e}"));
            }
        }
    }

    fn stop_output(&mut self, ctx: &mut Ctx) {
        let Some(run) = self.running.as_mut() else {
            return;
        };
        if let Some(output) = run.output.take() {
            output.stop(ctx);
            let model = run.model.lock().expect("model lock");
            let _ = model.commands.send(Command::Output(None));
        }
    }

    /// A new output setup: the feed starts again on it (a caller reconnects by itself).
    fn restart_output(&mut self, ctx: &mut Ctx, next: (config::OutputConfig, f32)) {
        self.stop_output(ctx);
        if let Some(run) = self.running.as_ref() {
            let mut model = run.model.lock().expect("model lock");
            (model.config.output, model.config.target_lufs) = next;
        }
        self.start_output(ctx);
    }

    fn start_detection(&mut self) {
        let Some(run) = self.running.as_ref() else {
            return;
        };
        let config = run.model.lock().expect("model lock").config.clone();
        self.start_detection_on(&config);
    }

    /// Listens on `config`'s role microphones (the model may not hold it yet: a rebuild is still running).
    fn start_detection_on(&mut self, config: &BroadcastConfig) {
        let Some(run) = self.running.as_mut() else {
            return;
        };
        let commands = run.model.lock().expect("model lock").commands.clone();
        let started = detect::Detection::start(
            commands,
            run.rate,
            config,
            run.quiet.clone(),
            run.model.clone(),
        );
        match started {
            Ok(detection) => run.detection = detection,
            Err(e) => {
                log::error!("broadcast: no detection: {e}");
                let model = run.model.lock().expect("model lock");
                model.event("error", format!("The detection didn't start: {e}"));
            }
        }
    }

    fn stop_detection(&mut self) {
        let Some(run) = self.running.as_mut() else {
            return;
        };
        if let Some(detection) = run.detection.take() {
            detection.stop();
        }
    }

    /// A new detection setup or new role microphones: listening starts again, keeping the quiet levels.
    fn restart_detection(&mut self, next: &BroadcastConfig) {
        self.stop_detection();
        self.start_detection_on(next);
    }

    fn on_air(&mut self, a: OnAirArgs) -> Result<Value, Failure> {
        let run = self.running()?;
        run.hand = a.on_air == OnAir::Backup;
        let Some(output) = run.output.as_ref() else {
            return Ok(Value::Null);
        };
        output.set_hand(run.hand);
        Ok(output.status())
    }

    fn with_model<T>(&mut self, f: impl FnOnce(&mut Model) -> T) -> Result<T, Failure> {
        let run = self.running()?;
        let mut model = run.model.lock().expect("model lock");
        Ok(f(&mut model))
    }

    fn console(&mut self, a: ConsoleArgs) -> Result<Value, Failure> {
        self.with_model(|m| {
            let mut changed = Vec::new();
            for s in a.states {
                if m.console.insert(s.source, s.open) != Some(s.open) {
                    changed.push(format!(
                        "input {} {}",
                        s.source,
                        if s.open { "open" } else { "closed" }
                    ));
                }
            }
            if !changed.is_empty() {
                m.event("console", format!("Console: {}", changed.join(", ")));
            }
            m.sync_opens(false);
            json!({})
        })
    }

    fn solo(&mut self, a: SoloArgs) -> Result<Value, Failure> {
        self.with_model(|m| {
            let send = |c: Command| {
                let _ = m.commands.send(c);
            };
            if a.clear.unwrap_or(false) || (a.node.is_some() && a.exclusive.unwrap_or(false)) {
                send(Command::SoloClear);
            }
            if let Some(mode) = a.mode {
                send(Command::SoloAfl(mode == SoloMode::Afl));
            }
            if let Some(node) = a.node {
                send(Command::Solo(node, a.on.unwrap_or(true)));
            }
            if a.clear.unwrap_or(false) || (a.node.is_some() && a.exclusive.unwrap_or(false)) {
                m.solo.clear();
            }
            if let Some(mode) = a.mode {
                m.solo_afl = mode == SoloMode::Afl;
            }
            if let Some(node) = a.node {
                m.solo.retain(|n| *n != node);
                if a.on.unwrap_or(true) {
                    m.solo.push(node);
                }
            }
            status::solo(m)
        })
    }

    fn add_probe(
        &mut self,
        point: ProbePoint,
        seconds: f32,
    ) -> Result<(u64, graph::probe::ProbeReader), Failure> {
        let run = self.running()?;
        let key = run.next_probe;
        run.next_probe += 1;
        let (probe, reader) = Probe::new(key, point, run.rate, seconds);
        let model = run.model.lock().expect("model lock");
        let _ = model.commands.send(Command::AddProbe(probe));
        Ok((key, reader))
    }

    fn play(&mut self, a: PlayArgs) -> Result<Value, Failure> {
        let run = self.running()?;
        let mut model = run.model.lock().expect("model lock");
        let playback = offline::playback::Playback::start(a.job, &model.config.channels, run.rate)
            .map_err(Failure::failed)?;
        let (name, seconds) = (
            playback.name.clone(),
            playback.length as f64 / run.rate as f64,
        );
        model.playing = Some(name.clone());
        let _ = model.commands.send(Command::Play(playback));
        model.event("playback", format!("Playing {name} into the mix"));
        Ok(json!({ "name": name, "positionS": 0, "durationS": seconds }))
    }

    fn play_stop(&mut self) -> Result<Value, Failure> {
        self.with_model(|m| {
            let _ = m.commands.send(Command::PlayStop);
            m.playing = None;
            m.sync_opens(true);
            m.event("playback", "Playback stopped".into());
            json!({})
        })
    }
}

impl Module for Broadcast {
    fn namespace(&self) -> &'static str {
        "broadcast"
    }

    fn handle(&mut self, action: &str, raw: Value, ctx: &mut Ctx) -> Result<Value, Failure> {
        match action {
            "start" => self.start(args(raw)?, ctx),
            "stop" => {
                self.stop(ctx, None);
                Ok(json!({}))
            }
            "apply" => self.apply(args(raw)?, ctx),
            // The same checks as apply, while the mix is stopped too: the server saves only a setup that would run.
            "validate" => {
                let ApplyArgs { config, cards } = args(raw)?;
                config.validate().map_err(Failure::bad_request)?;
                if let Some(cards) = cards {
                    cards::check(&config, None, &cards).map_err(Failure::bad_request)?;
                }
                Ok(json!({}))
            }
            "console" => self.console(args(raw)?),
            "scene" => {
                let SceneArgs { scene } = args(raw)?;
                self.with_model(|m| {
                    m.scene = scene;
                    m.resolve_profile(false);
                    m.profile_status()
                })
            }
            "profile" => {
                let ProfileArgs { profile } = args(raw)?;
                self.with_model(|m| {
                    m.manual = profile.filter(|p| p != config::AUTO);
                    m.resolve_profile(false);
                    m.profile_status()
                })
            }
            "solo" => self.solo(args(raw)?),
            "onAir" => self.on_air(args(raw)?),
            "testFeedDrop" => {
                if !test_hooks() {
                    return Err(Failure::unknown_action("broadcast.testFeedDrop"));
                }
                let Some(output) = self.running()?.output.as_ref() else {
                    return Err(Failure::bad_request("No feed to drop"));
                };
                output.drop_feed();
                Ok(json!({}))
            }
            "status" => {
                let run = self.running.as_ref();
                Ok(run.map_or_else(status::stopped, |r| {
                    let output = r
                        .output
                        .as_ref()
                        .map_or(Value::Null, output::Output::status);
                    let heard = r
                        .detection
                        .as_ref()
                        .map(|d| d.status.lock().expect("detect status").clone());
                    let model = r.model.lock().expect("model lock");
                    let mut status = status::live(
                        &model, &r.shared, &r.device, r.rate, r.started, output, heard,
                    );
                    status["cards"] = r.cards.rows(&model, ctx.engine, r.inputs);
                    status
                }))
            }
            "meters" => {
                let MetersArgs { on } = args(raw)?;
                let run = self.running()?;
                run.shared.meters_on.store(on, Ordering::Relaxed);
                Ok(json!({}))
            }
            "insertParams" => {
                let a: InsertParamsArgs = args(raw)?;
                let run = self.running()?;
                status::insert_params(&run.model.lock().expect("model lock"), a.node, &a.insert)
            }
            "diagnose" => {
                let DiagnoseArgs { channel } = args(raw)?;
                let run = self.running()?;
                let model = run.model.lock().expect("model lock");
                let input = |c: &config::ChannelConfig| run.cards.input_of(&model, c);
                status::diagnose(&model, &run.shared, channel, input)
            }
            "resetLoudness" => {
                let run = self.running()?;
                run.shared.reset_loudness.store(true, Ordering::Relaxed);
                Ok(json!({}))
            }
            "render" => {
                let RenderArgs { job, dir, out } = args(raw)?;
                if self.rendering.load(Ordering::Relaxed) {
                    return Err(Failure::failed("A render is running"));
                }
                offline::render::spawn(job, dir, out, ctx.out.clone(), self.rendering.clone())
                    .map_err(Failure::bad_request)?;
                Ok(json!({ "started": true }))
            }
            "play" => self.play(args(raw)?),
            "playStop" => self.play_stop(),
            "record" => {
                let a: RecordArgs = args(raw)?;
                let point = ProbePoint {
                    node: a.node,
                    stage: a.stage,
                };
                let seconds = a.seconds;
                if !(0.5..=600.0).contains(&seconds) {
                    return Err(Failure::bad_request("`seconds` is 0.5-600"));
                }
                let (key, reader) = self.add_probe(point, 2.0)?;
                let run = self.running()?;
                let model = run.model.lock().expect("model lock");
                let commands = model.commands.clone();
                drop(model);
                let rate = run.rate;
                let responder = ctx.defer(Duration::from_secs_f32(seconds + 20.0));
                offline::record::spawn(
                    reader,
                    a.path,
                    seconds,
                    rate,
                    move || {
                        let _ = commands.send(Command::RemoveProbe(key));
                    },
                    responder,
                );
                Ok(Value::Null)
            }
            _ => Err(Failure::unknown_action(&format!("broadcast.{action}"))),
        }
    }

    fn stream_lost(&mut self, device: &str, reason: &str, ctx: &mut Ctx) {
        let Some(run) = self.running.as_mut() else {
            return;
        };
        if run.device == device && !ctx.engine.runs(device, run.tap) {
            return self.stop(ctx, Some("streamLost"));
        }
        run.cards.stream_lost(device, reason, ctx.engine);
        self.say_cards(false, ctx);
    }

    fn tick(&mut self, ctx: &mut Ctx) {
        let Some(run) = self.running.as_mut() else {
            return;
        };
        // What the mix thread let go of is freed here, off its thread.
        while let Ok(garbage) = run.garbage.try_recv() {
            if let Garbage::Playback(_) = garbage {
                let mut model = run.model.lock().expect("model lock");
                if model.playing.is_some() {
                    model.playing = None;
                    model.sync_opens(true);
                }
            }
        }
        if run.shared.stop.load(Ordering::Relaxed) {
            return self.stop(ctx, Some("mixFailed"));
        }
        run.cards.poll(ctx);
        let gone = run.cards.tidy(ctx, &run.model.lock().expect("model lock"));
        self.say_cards(gone, ctx);
    }

    fn busy(&self) -> bool {
        self.rendering.load(Ordering::Relaxed)
    }
}

/// The first channel that takes an input past the master card's `inputs`, in words.
fn beyond(config: &BroadcastConfig, inputs: usize) -> Option<String> {
    let on_it = config.channels.iter().filter(|c| c.card == 0);
    let c = on_it.into_iter().find(|c| usize::from(c.source) > inputs)?;
    Some(format!(
        "has {inputs} inputs: \"{}\" takes input {}",
        c.name, c.source
    ))
}

/// The channels the detection listens to, by name, card and input: a change to them restarts it.
fn listened(config: &BroadcastConfig) -> Vec<(&str, u8, u16)> {
    let d = &config.detect;
    let roles: Vec<&String> = d.speech.iter().chain(&d.team).chain(&d.room).collect();
    config
        .channels
        .iter()
        .filter(|c| roles.contains(&&c.name))
        .map(|c| (c.name.as_str(), c.card, c.source))
        .collect()
}

/// Whether this process serves a test server, which alone takes `broadcast.testFeedDrop`.
fn test_hooks() -> bool {
    std::env::var("CHURCH_HUB_TEST_MIXING_HOOKS").is_ok_and(|v| v == "true")
}

#[cfg(test)]
mod tests;
