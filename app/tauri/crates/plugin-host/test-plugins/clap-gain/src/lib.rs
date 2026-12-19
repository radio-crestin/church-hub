//! Church Hub Test Gain (CLAP): a stereo gain for the plugin host's tests (clack-plugin, MIT/Apache-2.0).
//!
//! Parameters: Gain (dB), Mode (Clean, Warm, Hot), Latency (samples: reported, and applied as a
//! delay; changing it asks the host for a restart) and Crash (1: the next block aborts the process,
//! for crash-isolation tests). Its state is the values but Crash (a restored plugin shouldn't
//! crash again).
//!
//! Like many real plug-ins it prints on stdout (when its factory is read and when it is created),
//! which must never reach the host's protocol. With `CHURCH_HUB_TEST_STRICT_THREADS` set it aborts
//! when processing starts on the thread that activated it (the main thread) or stops on another
//! thread than it started on: CLAP has both on the audio thread.

use clack_extensions::audio_ports::{AudioPortFlags, AudioPortInfo, AudioPortInfoWriter, AudioPortType, PluginAudioPorts, PluginAudioPortsImpl};
use clack_extensions::latency::{PluginLatency, PluginLatencyImpl};
use clack_extensions::params::{ParamDisplayWriter, ParamInfo, ParamInfoFlags, ParamInfoWriter, PluginAudioProcessorParams, PluginMainThreadParams, PluginParams};
use clack_extensions::state::{PluginState, PluginStateImpl};
use clack_plugin::events::event_types::ParamValueEvent;
use clack_plugin::plugin::features::{AUDIO_EFFECT, STEREO, UTILITY};
use clack_plugin::prelude::*;
use clack_plugin::stream::{InputStream, OutputStream};
use clack_plugin::utils::Cookie;
use std::ffi::CStr;
use std::fmt::Write as _;
use std::io::{Read, Write};
use std::sync::atomic::{AtomicU64, Ordering};
use std::thread::ThreadId;

pub const ID: &str = "com.church-hub.test.gain";
pub const NAME: &str = "Church Hub Test Gain (CLAP)";

pub const GAIN: u32 = 0;
pub const MODE: u32 = 1;
pub const LATENCY: u32 = 2;
pub const CRASH: u32 = 3;

const MODES: [&str; 3] = ["Clean", "Warm", "Hot"];
const STATE_MAGIC: &[u8; 4] = b"CHTG";
const SAVED: [u32; 3] = [GAIN, MODE, LATENCY];

struct ParamDef {
    name: &'static str,
    module: &'static str,
    min: f64,
    max: f64,
    default: f64,
    stepped: bool,
}

/// Indexed by parameter id.
const PARAMS: [ParamDef; 4] = [
    ParamDef { name: "Gain", module: "Main", min: -60.0, max: 12.0, default: 0.0, stepped: false },
    ParamDef { name: "Mode", module: "Main", min: 0.0, max: 2.0, default: 0.0, stepped: true },
    ParamDef { name: "Latency", module: "Test", min: 0.0, max: 512.0, default: 0.0, stepped: true },
    ParamDef { name: "Crash", module: "Test", min: 0.0, max: 1.0, default: 0.0, stepped: true },
];

fn def(id: ClapId) -> Option<&'static ParamDef> {
    PARAMS.get(id.get() as usize)
}

pub struct GainPlugin;

impl Plugin for GainPlugin {
    type AudioProcessor<'a> = GainProcessor<'a>;
    type Shared<'a> = GainShared<'a>;
    type MainThread<'a> = GainMainThread<'a>;

    fn declare_extensions(builder: &mut PluginExtensions<Self>, _shared: Option<&GainShared>) {
        builder
            .register::<PluginAudioPorts>()
            .register::<PluginParams>()
            .register::<PluginState>()
            .register::<PluginLatency>();
    }
}

impl DefaultPluginFactory for GainPlugin {
    fn get_descriptor() -> PluginDescriptor {
        println!("{NAME}: a banner on stdout");
        PluginDescriptor::new(ID, NAME)
            .with_vendor("Church Hub")
            .with_version("1.0.0")
            .with_features([AUDIO_EFFECT, UTILITY, STEREO])
    }

    fn new_shared(host: HostSharedHandle<'_>) -> Result<GainShared<'_>, PluginError> {
        println!("{NAME}: created");
        Ok(GainShared { host, values: PARAMS.map(|p| AtomicU64::new(p.default.to_bits())) })
    }

    fn new_main_thread<'a>(_host: HostMainThreadHandle<'a>, shared: &'a GainShared<'a>) -> Result<GainMainThread<'a>, PluginError> {
        Ok(GainMainThread { shared })
    }
}

/// The parameter values, shared by the main and audio threads.
pub struct GainShared<'a> {
    host: HostSharedHandle<'a>,
    values: [AtomicU64; 4],
}

impl<'a> PluginShared<'a> for GainShared<'a> {}

impl GainShared<'_> {
    fn get(&self, id: u32) -> f64 {
        f64::from_bits(self.values[id as usize].load(Ordering::Relaxed))
    }

    /// Sets a value (clamped, stepped ones rounded); true when the latency changed.
    fn set(&self, id: ClapId, value: f64) -> bool {
        let Some(def) = def(id) else { return false };
        let mut value = value.clamp(def.min, def.max);
        if def.stepped {
            value = value.round();
        }
        let old = f64::from_bits(self.values[id.get() as usize].swap(value.to_bits(), Ordering::Relaxed));
        id.get() == LATENCY && old != value
    }

    /// Applies the parameter changes in `events`; asks the host for a restart when the latency
    /// changed.
    fn apply(&self, events: &InputEvents) {
        let mut latency_changed = false;
        for event in events {
            if let Some(change) = event.as_event::<ParamValueEvent>() {
                if let Some(id) = change.param_id() {
                    latency_changed |= self.set(id, change.value());
                }
            }
        }
        if latency_changed {
            self.host.request_restart();
        }
    }

    fn latency(&self) -> usize {
        self.get(LATENCY) as usize
    }
}

pub struct GainMainThread<'a> {
    shared: &'a GainShared<'a>,
}

impl<'a> PluginMainThread<'a, GainShared<'a>> for GainMainThread<'a> {}

impl PluginMainThreadParams for GainMainThread<'_> {
    fn count(&self) -> u32 {
        PARAMS.len() as u32
    }

    fn get_info(&self, index: u32, info: &mut ParamInfoWriter) {
        let Some(def) = PARAMS.get(index as usize) else { return };
        let mut flags = ParamInfoFlags::IS_AUTOMATABLE;
        if def.stepped {
            flags |= ParamInfoFlags::IS_STEPPED;
        }
        if index == MODE {
            flags |= ParamInfoFlags::IS_ENUM;
        }
        info.set(&ParamInfo {
            id: ClapId::new(index),
            flags,
            cookie: Cookie::empty(),
            name: def.name.as_bytes(),
            module: def.module.as_bytes(),
            min_value: def.min,
            max_value: def.max,
            default_value: def.default,
        });
    }

    fn get_value(&self, id: ClapId) -> Option<f64> {
        def(id).map(|_| self.shared.get(id.get()))
    }

    fn value_to_text(&self, id: ClapId, value: f64, writer: &mut ParamDisplayWriter) -> std::fmt::Result {
        match id.get() {
            GAIN => write!(writer, "{value:.1} dB"),
            MODE => writer.write_str(MODES.get(value.round() as usize).ok_or(std::fmt::Error)?),
            LATENCY => write!(writer, "{} samples", value.round()),
            CRASH => writer.write_str(if value >= 0.5 { "On" } else { "Off" }),
            _ => Err(std::fmt::Error),
        }
    }

    fn text_to_value(&self, id: ClapId, text: &CStr) -> Option<f64> {
        let text = text.to_str().ok()?.trim();
        match id.get() {
            GAIN => leading_number(text.trim_end_matches("dB")),
            MODE => MODES.iter().position(|m| m.eq_ignore_ascii_case(text)).map(|i| i as f64).or_else(|| leading_number(text)),
            LATENCY => leading_number(text),
            CRASH => match text.to_ascii_lowercase().as_str() {
                "on" => Some(1.0),
                "off" => Some(0.0),
                other => leading_number(other),
            },
            _ => None,
        }
    }

    fn flush(&self, input: &InputEvents, _output: &mut OutputEvents) {
        self.shared.apply(input);
    }
}

/// The number at the start of `text` ("-6.0 dB" → -6).
fn leading_number(text: &str) -> Option<f64> {
    let text = text.trim();
    let end = text.find(|c: char| !(c.is_ascii_digit() || matches!(c, '-' | '+' | '.'))).unwrap_or(text.len());
    text[..end].parse().ok()
}

impl PluginStateImpl for GainMainThread<'_> {
    fn save(&self, output: &mut OutputStream) -> Result<(), PluginError> {
        output.write_all(STATE_MAGIC)?;
        for id in SAVED {
            output.write_all(&self.shared.get(id).to_le_bytes())?;
        }
        Ok(())
    }

    fn load(&self, input: &mut InputStream) -> Result<(), PluginError> {
        let mut magic = [0u8; 4];
        input.read_exact(&mut magic)?;
        if &magic != STATE_MAGIC {
            return Err(PluginError::Message("Not a Church Hub Test Gain state"));
        }
        for id in SAVED {
            let mut value = [0u8; 8];
            input.read_exact(&mut value)?;
            self.shared.set(ClapId::new(id), f64::from_le_bytes(value));
        }
        Ok(())
    }
}

impl PluginLatencyImpl for GainMainThread<'_> {
    fn get(&self) -> u32 {
        self.shared.latency() as u32
    }
}

impl PluginAudioPortsImpl for GainMainThread<'_> {
    fn count(&self, _is_input: bool) -> u32 {
        1
    }

    fn get(&self, index: u32, _is_input: bool, writer: &mut AudioPortInfoWriter) {
        if index == 0 {
            writer.set(&AudioPortInfo {
                id: ClapId::new(0),
                name: b"Main",
                channel_count: 2,
                flags: AudioPortFlags::IS_MAIN,
                port_type: Some(AudioPortType::STEREO),
                in_place_pair: None,
            });
        }
    }
}

pub struct GainProcessor<'a> {
    shared: &'a GainShared<'a>,
    /// One delay line per channel, as long as the latency was at activation.
    delays: [Vec<f32>; 2],
    positions: [usize; 2],
    /// Only with strict checks (`strict_thread`).
    activated_on: Option<ThreadId>,
    started_on: Option<ThreadId>,
}

/// This thread, when the test asks for strict threading checks. Only then: the thread handle is a
/// thread-local whose destructor would run after a test unloads the library.
fn strict_thread() -> Option<ThreadId> {
    static STRICT: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    STRICT.get_or_init(|| std::env::var_os("CHURCH_HUB_TEST_STRICT_THREADS").is_some()).then(|| std::thread::current().id())
}

/// Aborts on a broken threading rule.
fn check_thread(broken: bool, what: &str) {
    if broken {
        eprintln!("{NAME}: {what}");
        std::process::abort();
    }
}

impl<'a> PluginAudioProcessor<'a, GainShared<'a>, GainMainThread<'a>> for GainProcessor<'a> {
    fn activate(_host: HostAudioProcessorHandle<'a>, _main_thread: &GainMainThread<'a>, shared: &'a GainShared<'a>, _config: PluginAudioConfiguration) -> Result<Self, PluginError> {
        let latency = shared.latency();
        Ok(Self { shared, delays: [vec![0.0; latency], vec![0.0; latency]], positions: [0; 2], activated_on: strict_thread(), started_on: None })
    }

    fn start_processing(&mut self) -> Result<(), PluginError> {
        if let Some(here) = strict_thread() {
            check_thread(Some(here) == self.activated_on, "start_processing on the main thread");
            self.started_on = Some(here);
        }
        Ok(())
    }

    fn stop_processing(&mut self) {
        if let Some(here) = strict_thread() {
            check_thread(self.started_on != Some(here), "stop_processing off the audio thread");
        }
        self.started_on = None;
    }

    fn process(&mut self, _process: Process, mut audio: Audio, events: Events) -> Result<ProcessStatus, PluginError> {
        self.shared.apply(events.input);
        if self.shared.get(CRASH) >= 0.5 {
            std::process::abort();
        }
        let gain = 10f32.powf(self.shared.get(GAIN) as f32 / 20.0);
        let mode = self.shared.get(MODE) as u32;
        for mut port in &mut audio {
            let Some(channels) = port.channels()?.into_f32() else { continue };
            for (index, pair) in channels.into_iter().enumerate().take(2) {
                let mut tick = |x: f32| self.delay(index, shape(mode, x * gain));
                match pair {
                    ChannelPair::InputOutput(input, output) => input.iter().zip(output).for_each(|(i, o)| *o = tick(*i)),
                    ChannelPair::InPlace(buffer) => buffer.iter_mut().for_each(|s| *s = tick(*s)),
                    ChannelPair::OutputOnly(output) => output.fill(0.0),
                    ChannelPair::InputOnly(_) => {}
                }
            }
        }
        Ok(ProcessStatus::Continue)
    }
}

impl GainProcessor<'_> {
    fn delay(&mut self, channel: usize, x: f32) -> f32 {
        let line = &mut self.delays[channel];
        if line.is_empty() {
            return x;
        }
        let position = &mut self.positions[channel];
        let out = std::mem::replace(&mut line[*position], x);
        *position = (*position + 1) % line.len();
        out
    }
}

fn shape(mode: u32, x: f32) -> f32 {
    match mode {
        1 => x.tanh(),
        2 => (2.0 * x).tanh(),
        _ => x,
    }
}

impl PluginAudioProcessorParams for GainProcessor<'_> {
    fn flush(&mut self, input: &InputEvents, _output: &mut OutputEvents) {
        self.shared.apply(input);
    }
}

clack_export_entry!(SinglePluginEntry<GainPlugin>);
