//! Opens one realtime stream on a device: input only, output only or full duplex (both on one clock), at the
//! device's own sample rate unless asked for another, with a fixed buffer size where the device takes one.

use crate::block::Block;
use crate::card::Card;
use crate::devices::{asio_lock, find_card};
use crate::driver::Driver;
use crate::duplex::{
    build_bridge_output, build_input_only, build_output_only, build_ring_input, Bridge,
    MAX_CUSHION_BLOCKS,
};
use crate::null::{NullRunner, Sound, NULL_CHANNELS, NULL_DEVICE_ID, NULL_SAMPLE_RATE};
use crate::practice::PRACTICE_DEVICE_ID;
#[cfg(target_os = "linux")]
use crate::source_watch::{watch_source, SourceWatch};
use crate::stats::StreamStats;
use crate::test_cards::{self, TestCard};
use cpal::traits::StreamTrait;
use cpal::SampleFormat;
use serde::{Deserialize, Serialize};
use std::sync::atomic::Ordering;
use std::sync::Arc;

/// What a stream runs every period. It must not allocate, lock or block.
pub type Callback = Box<dyn FnMut(&mut Block) + Send + 'static>;

/// The smallest and largest buffer a stream asks for.
const BUFFER_RANGE: (u32, u32) = (16, 1024);
const DEFAULT_BUFFER_FRAMES: u32 = 64;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct StreamOptions {
    /// None: the device's own rate.
    pub sample_rate: Option<u32>,
    /// Frames per period, 16-1024 (64 by default: 1.3 ms at 48 kHz), clamped to what the device takes.
    pub buffer_frames: u32,
    pub input: bool,
    pub output: bool,
    /// Duplex: blocks of input held before the output uses them. None: 0 on macOS (CoreAudio runs both on one
    /// thread's clock), 1 elsewhere. Grows a block after each underrun, up to 4.
    pub cushion_blocks: Option<u32>,
}

impl Default for StreamOptions {
    fn default() -> Self {
        Self {
            sample_rate: None,
            buffer_frames: DEFAULT_BUFFER_FRAMES,
            input: true,
            output: true,
            cushion_blocks: None,
        }
    }
}

/// A stream's latency in frames at its rate.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Latency {
    /// From the moment sound reaches the device's input to the callback that gets it: the host's own figure
    /// (cpal's capture timestamp, which includes the driver's and the converter's latency where the host reports
    /// them), else the buffer size. 0 without input.
    pub input_frames: u32,
    /// From the callback to the moment its output is heard: the host's figure (cpal's playback timestamp), else
    /// the buffer size. 0 without output.
    pub output_frames: u32,
    /// Duplex: input held in hand before the output uses it.
    pub cushion_frames: u32,
    /// Input to output through the stream: the three added up (what delay compensation lines up against).
    pub total_frames: u32,
    /// Whether the host reported `inputFrames` and `outputFrames` (false: they are the buffer size, an estimate;
    /// the null and practice devices always are).
    pub reported: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StreamInfo {
    pub device_id: String,
    pub device_name: String,
    pub host: String,
    pub sample_rate: u32,
    pub sample_format: String,
    /// The buffer size asked of the host, after clamping to what the device takes (`stats.callbackFrames` says what
    /// it actually hands over).
    pub buffer_frames: u32,
    pub input_channels: u16,
    pub output_channels: u16,
}

/// A running stream; stops when dropped.
pub struct Stream {
    pub info: StreamInfo,
    pub stats: Arc<StreamStats>,
    _running: Running,
}

enum Running {
    Cpal {
        _streams: Vec<cpal::Stream>,
        #[cfg(target_os = "linux")]
        _source: Option<SourceWatch>,
    },
    Null(#[allow(dead_code)] NullRunner),
}

impl Stream {
    pub fn latency(&self) -> Latency {
        let cushion_frames = self.stats.cushion_frames.load(Ordering::Relaxed);
        let (host_input, host_output) = self.stats.host_latency();
        let side = |channels: u16, host: Option<u32>| match channels {
            0 => (0, true),
            _ => host.map_or((self.info.buffer_frames, false), |f| (f, true)),
        };
        let (input_frames, input_reported) = side(self.info.input_channels, host_input);
        let (output_frames, output_reported) = side(self.info.output_channels, host_output);
        Latency {
            input_frames,
            output_frames,
            cushion_frames,
            total_frames: input_frames + output_frames + cushion_frames,
            reported: input_reported && output_reported,
        }
    }
}

/// Opens `device_id` (a listed id, a device name, `null`, or `practice`: the practice mixer's card, not listed) and
/// starts running `callback`.
pub fn open_stream(
    device_id: &str,
    options: &StreamOptions,
    callback: Callback,
) -> Result<Stream, String> {
    if !options.input && !options.output {
        return Err("A stream needs input, output or both".into());
    }
    let buffer = options.buffer_frames.clamp(BUFFER_RANGE.0, BUFFER_RANGE.1);
    let sample_rate = options.sample_rate.unwrap_or(NULL_SAMPLE_RATE);
    if device_id == NULL_DEVICE_ID {
        let null = MadeUp {
            name: crate::devices::null_device().name,
            host: "Null",
            sample_rate,
            inputs: NULL_CHANNELS,
            outputs: NULL_CHANNELS,
            speed: 1.0,
            sound: Box::new(|input, _, frames| input.clear(frames)),
        };
        return open_made_up(device_id, null, options, buffer, callback);
    }
    if device_id == PRACTICE_DEVICE_ID {
        let practice = MadeUp {
            name: "Practice mixer USB".into(),
            host: "Null",
            sample_rate,
            inputs: NULL_CHANNELS,
            outputs: NULL_CHANNELS,
            speed: 1.0,
            sound: crate::practice::band(sample_rate),
        };
        return open_made_up(device_id, practice, options, buffer, callback);
    }
    if let Some(card) = test_cards::find(device_id) {
        return open_test_card(device_id, card?, options, buffer, callback);
    }
    let card = find_card(device_id).ok_or_else(|| format!("No audio device {device_id}"))?;
    // Not while a listing loads another ASIO driver: the one this needs couldn't load.
    let _asio = asio_lock(card.host);
    open_card(&card, options, buffer, callback).map_err(|e| asio_hint(card.host.name(), e))
}

/// A card there is no hardware for, run by a clock thread.
struct MadeUp {
    name: String,
    host: &'static str,
    sample_rate: u32,
    inputs: u16,
    outputs: u16,
    /// How fast its clock runs against this computer's.
    speed: f64,
    sound: Sound,
}

fn open_made_up(
    device_id: &str,
    card: MadeUp,
    options: &StreamOptions,
    buffer: u32,
    callback: Callback,
) -> Result<Stream, String> {
    let sample_rate = card.sample_rate;
    let input_channels = if options.input { card.inputs } else { 0 };
    let output_channels = if options.output { card.outputs } else { 0 };
    let stats = Arc::new(StreamStats::new());
    let driver = Driver::new(
        input_channels as usize,
        output_channels as usize,
        sample_rate,
        callback,
        stats.clone(),
    );
    let runner = NullRunner::start(driver, buffer as usize, sample_rate, card.speed, card.sound)?;
    Ok(Stream {
        info: StreamInfo {
            device_id: device_id.into(),
            device_name: card.name,
            host: card.host.into(),
            sample_rate,
            sample_format: "f32".into(),
            buffer_frames: buffer,
            input_channels,
            output_channels,
        },
        stats,
        _running: Running::Null(runner),
    })
}

/// A test card opens as hardware would: at its own rate only, and with no outputs to play on.
fn open_test_card(
    device_id: &str,
    card: TestCard,
    options: &StreamOptions,
    buffer: u32,
    callback: Callback,
) -> Result<Stream, String> {
    if let Some(rate) = options.sample_rate.filter(|rate| *rate != card.rate) {
        return Err(format!("The device can't record at {rate} Hz"));
    }
    if options.output {
        return Err(format!("The device can't play at {} Hz", card.rate));
    }
    card.wait_to_open();
    let made_up = MadeUp {
        host: "Test",
        sample_rate: card.rate,
        inputs: card.inputs,
        outputs: 0,
        speed: card.speed(),
        sound: card.sound(),
        name: card.name,
    };
    let stream = open_made_up(device_id, made_up, options, buffer, callback)?;
    let Running::Null(clock) = &stream._running else {
        unreachable!("a clock thread runs it")
    };
    test_cards::watch_plug(device_id, clock.stop.clone(), stream.stats.clone())?;
    Ok(stream)
}

/// The config one direction uses: the asked-for rate, then the most channels, then the best format
/// (F32 > I32 > I24 > I16): a mixer's 32 channels matter more than its sample format.
fn pick_config(
    configs: Vec<cpal::SupportedStreamConfigRange>,
    sample_rate: u32,
    buffer: u32,
) -> Option<(cpal::StreamConfig, SampleFormat)> {
    let best = configs
        .into_iter()
        .filter(|c| c.contains_rate(sample_rate) && format_rank(c.sample_format()) > 0)
        .max_by_key(|c| (c.channels(), format_rank(c.sample_format())))?;
    let buffer_size = match best.buffer_size() {
        cpal::SupportedBufferSize::Range { min, max } => {
            cpal::BufferSize::Fixed(buffer.clamp(*min, *max))
        }
        cpal::SupportedBufferSize::Unknown => cpal::BufferSize::Fixed(buffer),
    };
    let format = best.sample_format();
    let mut config = best.with_sample_rate(sample_rate).config();
    config.buffer_size = buffer_size;
    Some((config, format))
}

fn format_rank(format: SampleFormat) -> u8 {
    match format {
        SampleFormat::F32 => 4,
        SampleFormat::I32 => 3,
        SampleFormat::I24 => 2,
        SampleFormat::I16 => 1,
        _ => 0,
    }
}

fn open_card(
    card: &Card,
    options: &StreamOptions,
    buffer: u32,
    callback: Callback,
) -> Result<Stream, String> {
    let card_rate = card.rate()?;
    let sample_rate = options.sample_rate.unwrap_or(card_rate);
    let input = if options.input {
        let picked = pick_config(card.input_configs(), sample_rate, buffer);
        let (config, format) =
            picked.ok_or_else(|| format!("The device can't record at {sample_rate} Hz"))?;
        card.input.as_ref().map(|device| (device, config, format))
    } else {
        None
    };
    let output = if options.output {
        let picked = pick_config(card.output_configs(), sample_rate, buffer);
        let (config, format) =
            picked.ok_or_else(|| format!("The device can't play at {sample_rate} Hz"))?;
        card.output.as_ref().map(|device| (device, config, format))
    } else {
        None
    };
    let fixed = |config: &cpal::StreamConfig| match config.buffer_size {
        cpal::BufferSize::Fixed(n) => n,
        cpal::BufferSize::Default => buffer,
    };
    let stats = Arc::new(StreamStats::new());
    let in_channels = input.as_ref().map_or(0, |(_, c, _)| c.channels);
    let out_channels = output.as_ref().map_or(0, |(_, c, _)| c.channels);
    let driver = Driver::new(
        in_channels as usize,
        out_channels as usize,
        sample_rate,
        callback,
        stats.clone(),
    );
    #[cfg(target_os = "linux")]
    let source = card
        .served_source()
        .filter(|_| input.is_some())
        .map(|name| watch_source(&name, stats.clone()))
        .transpose()?;
    let (streams, block, format) = match (input, output) {
        (Some((device, config, format)), None) => {
            let block = fixed(&config);
            (
                vec![build_input_only(device, config, format, driver)?],
                block,
                format,
            )
        }
        (None, Some((device, config, format))) => {
            let block = fixed(&config);
            (
                vec![build_output_only(device, config, format, driver)?],
                block,
                format,
            )
        }
        (Some((source, in_config, in_format)), Some((sink, out_config, out_format))) => {
            let block = fixed(&out_config) as usize;
            let cushion = options
                .cushion_blocks
                .map(|b| b as usize)
                .unwrap_or(if cfg!(target_os = "macos") { 0 } else { 1 })
                .min(MAX_CUSHION_BLOCKS);
            let in_stride = in_config.channels as usize;
            let ring_frames = crate::block::MAX_BLOCK_FRAMES * 2;
            let (producer, consumer) = rtrb::RingBuffer::<f32>::new(ring_frames * in_stride);
            let input_stream =
                build_ring_input(source, in_config, in_format, producer, stats.clone())?;
            let bridge = Bridge::new(
                driver,
                consumer,
                in_stride,
                out_config.channels as usize,
                block,
                cushion,
                sample_rate,
            );
            let output_stream = build_bridge_output(sink, out_config, out_format, bridge)?;
            (vec![input_stream, output_stream], block as u32, out_format)
        }
        (None, None) => unreachable!("checked above"),
    };
    for stream in &streams {
        stream.play().map_err(|e| e.to_string())?;
    }
    let id = card.id().unwrap_or_default();
    let name = card.name().unwrap_or_else(|| id.clone());
    Ok(Stream {
        info: StreamInfo {
            device_id: id,
            device_name: name,
            host: card.host.name().into(),
            sample_rate,
            sample_format: format.to_string(),
            buffer_frames: block,
            input_channels: in_channels.min(crate::MAX_CHANNELS as u16),
            output_channels: out_channels.min(crate::MAX_CHANNELS as u16),
        },
        stats,
        _running: Running::Cpal {
            _streams: streams,
            #[cfg(target_os = "linux")]
            _source: source,
        },
    })
}

/// An ASIO device that won't open is most often held by a program whose driver doesn't share it, or set to another
/// rate in its control panel: the error says so, and what to use instead.
fn asio_hint(host: &str, error: String) -> String {
    if host != "ASIO" {
        return error;
    }
    format!(
        "{error}. Its ASIO driver may be in use by another program that doesn't share it (a DAW, OBS) or set to another sample rate in its control panel: close that program or check the rate, or use the mixer's Windows (WASAPI) device, which on an XR18 carries USB 1-8 only"
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::AtomicU64;

    #[test]
    fn the_null_device_runs_the_callback_on_its_clock() {
        let blocks = Arc::new(AtomicU64::new(0));
        let counted = blocks.clone();
        let options = StreamOptions {
            buffer_frames: 480,
            ..StreamOptions::default()
        };
        let stream = open_stream(
            "null",
            &options,
            Box::new(move |block| {
                assert_eq!(
                    (block.input.len(), block.output.len(), block.frames),
                    (32, 32, 480)
                );
                assert_eq!(block.position, counted.load(Ordering::Relaxed) * 480);
                counted.fetch_add(1, Ordering::Relaxed);
            }),
        )
        .unwrap();
        std::thread::sleep(std::time::Duration::from_millis(120));
        drop(stream);
        let ran = blocks.load(Ordering::Relaxed);
        assert!((8..=14).contains(&ran), "{ran} blocks of 10 ms in 120 ms");
    }

    #[test]
    fn an_asio_device_that_wont_open_says_why() {
        let error = asio_hint("ASIO", "The device is not available".into());
        assert!(error.starts_with("The device is not available. Its ASIO driver may be in use"));
        assert_eq!(asio_hint("WASAPI", "busy".into()), "busy");
    }

    #[test]
    fn buffer_sizes_stay_in_range() {
        let stream = open_stream(
            "null",
            &StreamOptions {
                buffer_frames: 4,
                input: true,
                output: false,
                ..Default::default()
            },
            Box::new(|_| {}),
        )
        .unwrap();
        assert_eq!(
            (stream.info.buffer_frames, stream.info.output_channels),
            (16, 0)
        );
        assert_eq!(stream.latency().output_frames, 0);
    }
}
