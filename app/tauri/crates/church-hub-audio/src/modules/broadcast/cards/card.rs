//! One extra card: opening, running, or lost and waiting to be tried again.

use super::super::config::BroadcastConfig;
use super::super::layout::Layout;
use super::check::beyond;
use crate::registry::Ctx;
use audio_io::{
    is_asio, listed_name, ClockedReader, ClockedStats, ClockedTap, NodeId, StreamInfo,
    StreamOptions,
};
use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::{Duration, Instant};

/// Between two tries at a card that is lost.
const RETRY: Duration = Duration::from_secs(3);
/// A card that gives no sound for this long, though its driver reports nothing, is opened anew.
const SILENT: Duration = Duration::from_secs(3);
/// Its blocks: short enough to add little delay, long enough for a cheap USB microphone.
const BUFFER_FRAMES: u32 = 256;

pub enum State {
    /// A thread is opening it.
    Opening,
    Running(Running),
    /// To be tried again then.
    Lost(Instant),
}

pub struct Running {
    pub node: NodeId,
    pub stats: Arc<ClockedStats>,
    /// The frames its stream had given when last seen to go up, and when that was.
    frames: (u64, Instant),
}

pub struct Card {
    pub key: u64,
    pub device: String,
    /// Asked for; none: the card's own.
    rate: Option<u32>,
    pub state: State,
    /// Why it is lost.
    why: Option<String>,
    /// As people know it, and what it had when it last ran.
    pub name: String,
    pub inputs: usize,
    pub sample_rate: u32,
    /// Times it was late before it was last opened.
    late_before: u64,
    /// What `news` said last: whether it runs, and what is wrong.
    said: Option<(bool, Option<String>)>,
}

impl Card {
    pub fn new(key: u64, device: String, rate: Option<u32>) -> Self {
        Self {
            key,
            name: listed_name(&device).unwrap_or_else(|| device.clone()),
            device,
            rate,
            state: State::Lost(Instant::now()),
            why: None,
            inputs: 0,
            sample_rate: 0,
            late_before: 0,
            said: None,
        }
    }

    pub fn is_opening(&self) -> bool {
        matches!(self.state, State::Opening)
    }

    pub fn running(&self) -> Option<&Running> {
        match &self.state {
            State::Running(running) => Some(running),
            _ => None,
        }
    }

    pub fn underruns(&self) -> u64 {
        let now = self.running();
        self.late_before + now.map_or(0, |r| r.stats.underruns.load(Ordering::Relaxed))
    }

    /// Another rate asked for: it opens anew, unless it runs at that one.
    pub fn set_rate(&mut self, rate: Option<u32>, ctx: &mut Ctx) {
        let same = rate.is_none_or(|rate| rate == self.sample_rate);
        self.rate = rate;
        if self.running().is_some() && !same {
            self.close(ctx);
            self.leave(Instant::now());
        }
    }

    /// One step on: opens it when it is time (`make`: its node, and what reads it), or finds it silent. Returns the
    /// reader once it runs.
    pub fn poll(
        &mut self,
        ctx: &mut Ctx,
        master: &str,
        make: impl FnOnce(&StreamInfo) -> (ClockedTap, ClockedReader),
    ) -> Option<ClockedReader> {
        match &self.state {
            State::Running(_) => {
                self.listen(ctx);
                return None;
            }
            State::Lost(again) if Instant::now() < *again => return None,
            _ => {}
        }
        if is_asio(&self.device) && is_asio(master) {
            self.lose("Windows runs one ASIO driver at a time, and the mix's own card uses it: choose this card's other (WASAPI) entry".into());
            return None;
        }
        let options = StreamOptions {
            sample_rate: self.rate,
            buffer_frames: BUFFER_FRAMES,
            input: true,
            output: false,
            ..Default::default()
        };
        let mut opened = None;
        let polled = ctx.engine.poll_node(&self.device, &options, false, |info| {
            let (tap, reader) = make(info);
            opened = Some((info.clone(), reader));
            Box::new(tap)
        });
        match (polled, opened) {
            (None, _) => {
                self.state = State::Opening;
                None
            }
            (Some(Ok(node)), Some((info, reader))) => {
                self.name = info.device_name;
                self.inputs = usize::from(info.input_channels);
                self.sample_rate = info.sample_rate;
                self.why = None;
                self.state = State::Running(Running {
                    node,
                    stats: reader.stats(),
                    frames: (0, Instant::now()),
                });
                Some(reader)
            }
            (Some(Err(e)), _) => {
                self.lose(e);
                None
            }
            (Some(Ok(_)), None) => unreachable!("a node is made before it runs"),
        }
    }

    /// A driver can stop giving sound and say nothing.
    fn listen(&mut self, ctx: &mut Ctx) {
        let State::Running(running) = &mut self.state else {
            return;
        };
        let stream = ctx.engine.stream_of(&self.device, running.node);
        let frames = stream.map_or(0, |s| s.stats.frames.load(Ordering::Relaxed));
        if frames != running.frames.0 {
            running.frames = (frames, Instant::now());
        } else if running.frames.1.elapsed() > SILENT {
            self.close(ctx);
            self.lose("no sound comes from it".into());
        }
    }

    pub fn lose(&mut self, why: String) {
        self.why = Some(why);
        self.leave(Instant::now() + RETRY);
    }

    fn leave(&mut self, again: Instant) {
        self.late_before = self.underruns();
        self.state = State::Lost(again);
    }

    /// Lets the device go. What reads it stays with the mix, which fades it out.
    pub fn close(&mut self, ctx: &mut Ctx) {
        match &self.state {
            State::Running(running) => {
                // The stream may be gone already (stream_lost): the node went with it.
                let _ = ctx.engine.remove_node(&self.device, running.node);
            }
            State::Opening => ctx.engine.forget_opening(&self.device, false),
            State::Lost(_) => {}
        }
    }

    /// What is wrong with it, if anything: why it is lost, or which channel asks for an input it hasn't.
    pub fn error(&self, config: &BroadcastConfig, layout: &Layout) -> Option<String> {
        match &self.state {
            State::Running(_) => beyond(config, layout, self),
            _ => self.why.clone().or(Some("it is still opening".into())),
        }
    }

    /// What changed since the last call, for people to read.
    pub fn news(&mut self, config: &BroadcastConfig, layout: &Layout) -> Option<String> {
        let now = (self.running().is_some(), self.error(config, layout));
        let before = self.said.replace(now.clone());
        if before.as_ref() == Some(&now) {
            return None;
        }
        let name = &self.name;
        Some(match now {
            (true, None) => match before {
                Some((false, _)) => format!("{name} is back"),
                _ => format!("{name} plays into the mix"),
            },
            (true, Some(error)) => format!("{name} plays into the mix, but {error}"),
            (false, error) => format!(
                "{name} is silent: {}. It is tried again every {} s",
                error.unwrap_or_default(),
                RETRY.as_secs()
            ),
        })
    }
}
