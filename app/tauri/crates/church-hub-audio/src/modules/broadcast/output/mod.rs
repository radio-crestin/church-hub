//! The broadcast output (CH-299, no install): the mix, with the backup leg ready in its place, served on this
//! computer (`feed`). OBS reads it as WAV over HTTP a fixed time behind, Church Hub's relay as SRT.

pub mod backup_leg;
pub mod control;
pub mod feed;
pub mod feed_shared;
pub mod mix_queue;
pub mod output_thread;
pub mod srt;
pub mod switch;
pub mod wav;

use super::config::{OutputConfig, Target};
use super::run::mix_thread::BLOCK;
use crate::out::Out;
use crate::registry::Ctx;
use audio_io::{NodeId, StreamOptions, Tap, TapSource};
use control::Control;
use feed::Feed;
use mix_queue::{MixBlock, MixQueue, WAIT_FRAMES};
use output_thread::OutputThread;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::Arc;

/// The SRT latency the relay's feed asks for, plus an AAC frame.
const SRT_MS: f64 = 120.0 + 1024.0 / 48.0;

#[derive(Default)]
pub struct OutputShared {
    pub stop: AtomicBool,
    /// The backup held by hand.
    pub hand: AtomicBool,
    /// The leg on air: the backup or not.
    pub leg: AtomicBool,
    pub since_ms: AtomicU64,
    pub failovers: AtomicU64,
    pub missed_blocks: AtomicU64,
    /// How long after the card recorded it the mix plays, in frames (`MixQueue`).
    pub mix_behind: AtomicU64,
}

pub struct Output {
    shared: Arc<OutputShared>,
    device: String,
    tap: NodeId,
    target: Target,
    feed: Control,
    latency: Arc<AtomicUsize>,
    rate: u32,
}

pub struct Start<'a> {
    pub device: &'a str,
    pub rate: u32,
    pub config: &'a OutputConfig,
    pub target_lufs: f32,
    /// The bundled ffmpeg, which only the relay's feed needs.
    pub ffmpeg: Option<PathBuf>,
    pub hand: bool,
    pub latency: Arc<AtomicUsize>,
    pub out: Out,
}

impl Output {
    /// Starts the output; the mix thread is to be given the returned queue (`Command::Output`).
    pub fn start(ctx: &mut Ctx, s: Start) -> Result<(Output, rtrb::Producer<MixBlock>), String> {
        // With no backup inputs the tap still paces the output on the card's clock; its leg is silence.
        let inputs: Vec<usize> = s
            .config
            .backup
            .iter()
            .map(|i| usize::from(*i) - 1)
            .collect();
        let clock = if inputs.is_empty() {
            vec![0]
        } else {
            inputs.clone()
        };
        let width = clock.len();
        let (tap, reader) = Tap::new(clock, TapSource::Input, s.rate as usize);
        let options = StreamOptions {
            input: true,
            output: false,
            ..Default::default()
        };
        let node = ctx.engine.add_node(s.device, &options, Box::new(tap))?;
        let built = Self::threads(&s, reader, width, inputs.len());
        match built {
            Ok((shared, feed, producer)) => Ok((
                Output {
                    shared,
                    device: s.device.to_string(),
                    tap: node,
                    target: s.config.target,
                    feed,
                    latency: s.latency,
                    rate: s.rate,
                },
                producer,
            )),
            Err(e) => {
                let _ = ctx.engine.remove_node(s.device, node);
                Err(e)
            }
        }
    }

    #[allow(clippy::type_complexity)]
    fn threads(
        s: &Start,
        reader: audio_io::TapReader,
        width: usize,
        backup_inputs: usize,
    ) -> Result<(Arc<OutputShared>, Control, rtrb::Producer<MixBlock>), String> {
        let shared = Arc::new(OutputShared::default());
        shared.hand.store(s.hand, Ordering::Relaxed);
        shared.leg.store(s.hand, Ordering::Relaxed);
        shared.mix_behind.store(WAIT_FRAMES, Ordering::Relaxed);
        shared
            .since_ms
            .store(super::model::now_ms(), Ordering::Relaxed);
        let (feed, control) = Self::feed(s)?;
        let (producer, mix) = MixQueue::new();
        output_thread::spawn(OutputThread {
            reader,
            width,
            mix,
            leg: backup_leg::BackupLeg::new(backup_inputs, s.target_lufs, s.rate as f32, BLOCK)?,
            switch: switch::Switch::new(s.rate as f32, s.hand, backup_inputs > 0),
            feed,
            shared: shared.clone(),
            latency: s.latency.clone(),
            out: s.out.clone(),
        })?;
        Ok((shared, control, producer))
    }

    fn feed(s: &Start) -> Result<(Feed, Control), String> {
        if s.config.target == Target::Obs {
            let feed = wav::spawn(s.config.port, s.rate, s.out.clone())?;
            let control = Control::Wav(feed.shared.clone(), feed.line.clone());
            return Ok((Feed::Wav(feed), control));
        }
        let ffmpeg = s.ffmpeg.clone().ok_or("the bundled ffmpeg is missing")?;
        let args = srt::ffmpeg_args::ffmpeg_args(s.rate, s.config.bitrate_kbps, s.config.port);
        let feed = srt::spawn(s.config.port, ffmpeg, args, s.rate, s.out.clone())?;
        let control = Control::Srt(feed.shared.clone(), feed.child.clone());
        Ok((Feed::Srt(feed), control))
    }

    pub fn stop(&self, ctx: &mut Ctx) {
        self.shared.stop.store(true, Ordering::Relaxed);
        self.feed.stop();
        // The stream may be gone already (stream_lost): the node went with it.
        let _ = ctx.engine.remove_node(&self.device, self.tap);
    }

    pub fn set_hand(&self, backup: bool) {
        self.shared.hand.store(backup, Ordering::Relaxed);
    }

    /// The test hook: ends the feed once for whoever reads it, as a crash would.
    pub fn drop_feed(&self) {
        self.feed.drop_callers();
    }

    pub fn status(&self) -> Value {
        let s = &self.shared;
        let word = |backup: bool| if backup { "backup" } else { "mix" };
        let mix_ms = self.latency.load(Ordering::Relaxed) as f64 * 1000.0 / self.rate as f64;
        let feed_ms = match self.target {
            Target::Obs => wav::HOLD.as_secs_f64() * 1000.0,
            _ => SRT_MS,
        };
        let queue_ms = s.mix_behind.load(Ordering::Relaxed) as f64 * 1000.0 / self.rate as f64;
        json!({
            "target": self.target,
            "mode": word(s.hand.load(Ordering::Relaxed)),
            "leg": word(s.leg.load(Ordering::Relaxed)),
            "sinceMs": s.since_ms.load(Ordering::Relaxed),
            "failovers": s.failovers.load(Ordering::Relaxed),
            "missedBlocks": s.missed_blocks.load(Ordering::Relaxed),
            "feed": self.feed.shared().status(),
            "cardPpm": self.feed.card_ppm(),
            "cardAheadMs": self.feed.card_ahead_ms(),
            "latencyMs": {
                "mixMs": mix_ms,
                "queueMs": queue_ms,
                "feedMs": feed_ms,
                "totalMs": mix_ms + queue_ms + feed_ms,
            },
        })
    }
}
