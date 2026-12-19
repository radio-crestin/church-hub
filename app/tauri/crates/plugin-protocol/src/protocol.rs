//! What the engine and a plugin host process say to each other.
//!
//! Control: one JSON object per line. The engine writes `Request`s to the host's stdin; the host
//! answers each on stdout with `{"id": n, "ok": …}` or `{"id": n, "error": "…"}`, and writes
//! `Event`s (`{"event": …}`) whenever something changes on its side (the user turned a knob in the
//! plugin's window, the latency changed).
//!
//! Audio: a shared memory block (`shm`) and a doorbell (`doorbell`): see `ShmHeader`.

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU32, AtomicU64};

/// The plugin formats a host FX slot can load.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Vst3,
    Clap,
}

impl Format {
    pub fn as_str(self) -> &'static str {
        match self {
            Format::Vst3 => "vst3",
            Format::Clap => "clap",
        }
    }

    /// The effect id the engine uses for a plugin: "vst3:<class id>" or "clap:<plugin id>".
    pub fn effect_id(self, uid: &str) -> String {
        format!("{}:{uid}", self.as_str())
    }

    /// The format and plugin id in an effect id, when it names an installed plugin.
    pub fn parse_effect_id(id: &str) -> Option<(Format, &str)> {
        let (format, uid) = id.split_once(':')?;
        let format = match format {
            "vst3" => Format::Vst3,
            "clap" => Format::Clap,
            _ => return None,
        };
        (!uid.is_empty()).then_some((format, uid))
    }
}

/// One plugin in a bundle, as the scan finds it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginDescription {
    pub format: Format,
    /// VST3: the class id in hex; CLAP: the plugin id ("com.u-he.diva").
    pub uid: String,
    pub name: String,
    #[serde(default)]
    pub vendor: String,
    #[serde(default)]
    pub version: String,
    /// Ours ("reverb", "delay", "dynamics", "eq", "color", "modulation", "utility", "other").
    pub category: String,
    /// What the plugin says it is: VST3 subcategories ("Fx|Reverb"), CLAP features ("reverb", "stereo").
    #[serde(default)]
    pub features: Vec<String>,
    /// The bundle or file it was loaded from.
    pub path: String,
    /// False for instruments and anything that doesn't take audio in.
    pub effect: bool,
}

/// A request to the plugin host, with the id its answer carries.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Request {
    pub id: u64,
    #[serde(flatten)]
    pub command: Command,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "cmd", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Command {
    /// Loads the plugin and starts processing at this rate and block size. Answer: `Loaded`.
    Load {
        format: Format,
        path: String,
        uid: String,
        /// Audio channels in the shared block (the slot's width).
        channels: u32,
        sample_rate: f64,
        max_block: u32,
        generation: u32,
        /// The saved state to restore (base64), from `GetState` earlier.
        state: Option<String>,
    },
    /// The engine runs at another rate or block size now. Answer: `Probe`.
    Prepare { sample_rate: f64, max_block: u32, generation: u32 },
    /// Every parameter with its value now. Answer: `Vec<ParamDesc>`.
    Params,
    /// Answer: `Vec<ParamDesc>` of the parameters set, as they are now.
    SetParams { values: Vec<ParamSet> },
    /// Answer: `State`.
    GetState,
    SetState { data: String },
    /// The plugin's own factory presets (programs). Answer: `Vec<String>`.
    Programs,
    LoadProgram { index: u32 },
    /// Opens (or brings to the front) the plugin's own window on the desktop.
    OpenEditor,
    CloseEditor,
    /// The engine's heartbeat. Answer: null, from the host's main thread, so a host whose main thread hangs (a
    /// plug-in stuck in a call) stops answering and is restarted.
    Ping,
    Quit,
}

/// A parameter of a hosted plugin as an agent sees it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParamDesc {
    /// The plugin's own parameter id (VST3 ParamID, CLAP clap_id).
    pub id: u32,
    pub name: String,
    #[serde(default)]
    pub unit: String,
    /// The group it belongs to in the plugin ("EQ", "Band 2"), when it says.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub group: String,
    /// In the plugin's own units: CLAP's plain values; VST3's plain values when the plugin
    /// converts them, else 0-1.
    pub min: f64,
    pub max: f64,
    pub default: f64,
    pub value: f64,
    /// The value as the plugin shows it ("-12.0 dB", "Hall").
    pub text: String,
    /// 0: continuous; n: n + 1 values from min to max.
    pub steps: u32,
    /// For a stepped parameter with few steps: each step's text, from min up.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub choices: Vec<String>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub read_only: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub hidden: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub bypass: bool,
}

/// One parameter to set: `param` is its id or its name; the value as a number in the parameter's
/// units, or as text the plugin parses ("-12 dB", "Hall").
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParamSet {
    pub param: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
}

/// How the plugin did on a test run before it went live: its CPU in percent of each block's time,
/// and how often it allocated memory on the audio thread (which can glitch).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Probe {
    pub blocks: u32,
    pub average_percent: f32,
    pub peak_percent: f32,
    /// Allocations and frees on the audio thread after the first blocks (warm-up); None where the
    /// host can't count them.
    pub allocations: Option<u64>,
}

/// The answer to `Load`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Loaded {
    pub description: PluginDescription,
    /// Samples of delay the plugin adds.
    pub latency: u32,
    pub has_editor: bool,
    pub param_count: u32,
    /// How the plugin's buses were set up for the slot ("stereo in, stereo out").
    pub layout: String,
    pub probe: Probe,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct State {
    /// base64: VST3 a .vstpreset file's bytes, CLAP the plugin's state stream.
    pub data: String,
}

/// What the plugin host says without being asked.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "event", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Event {
    /// A parameter changed from the plugin's side (its window, a preset it loaded itself).
    ParamChanged { id: u32, value: f64, text: String },
    /// The parameter list changed (names, ranges or count).
    ParamsChanged,
    Latency { samples: u32 },
    /// The plugin's state after changes settled (a second after the last one): saved with the slot.
    State { data: String },
    EditorOpened,
    EditorClosed,
    Log { message: String },
}

/// The start of the shared audio block. After it: `channels` runs of `capacity` input samples,
/// then as many output runs.
///
/// One block, step by step: the engine's audio thread writes the input and `frames`, bumps
/// `request` and rings the doorbell. The host's audio thread wakes, processes, writes the output
/// and stores `done = request`. The engine waits for `done` until its deadline; if the plugin is
/// late it plays the slot dry (insert) or silent (send), and asks again only once `done` catches up.
#[repr(C, align(64))]
pub struct ShmHeader {
    pub magic: u32,
    pub version: u32,
    pub channels: u32,
    pub capacity: u32,
    pub request: AtomicU32,
    pub done: AtomicU32,
    pub frames: AtomicU32,
    /// The generation of the last `Load`/`Prepare` the host finished: processing at the engine's
    /// current rate and block size once it equals the engine's.
    pub prepared: AtomicU32,
    /// Nanoseconds the plugin took for the last block.
    pub process_ns: AtomicU32,
    /// Samples of delay the plugin reports now.
    pub latency: AtomicU32,
    /// Allocations and frees on the host's audio thread while processing, since it started
    /// (`NOT_COUNTED` where the host can't count them).
    pub allocations: AtomicU64,
}

pub const SHM_MAGIC: u32 = 0x4348_4658; // "CHFX"
pub const SHM_VERSION: u32 = 1;
/// The most frames the engine hands over at once (the engine's largest callback).
pub const SHM_CAPACITY: u32 = 8192;
pub const NOT_COUNTED: u64 = u64::MAX;

impl ShmHeader {
    /// Bytes of shared memory for `channels`.
    pub fn size(channels: u32) -> usize {
        std::mem::size_of::<ShmHeader>() + 2 * channels as usize * SHM_CAPACITY as usize * std::mem::size_of::<f32>()
    }
}

/// The plugin host's command line: `<program> <prefix…> run --shm <file> --doorbell <handle>`,
/// or `scan <bundle>`.
pub const RUN: &str = "run";
pub const SCAN: &str = "scan";

/// What `scan` prints on stdout: the plugins in the bundle.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ScanOutput {
    pub plugins: Vec<PluginDescription>,
}

/// Our category for what a plugin says it is (VST3 subcategories, CLAP features), by the first
/// word that tells.
pub fn category_of(features: &[String]) -> &'static str {
    let words: Vec<String> = features.iter().flat_map(|f| f.split(['|', ' ', '-', '_'])).map(|w| w.to_ascii_lowercase()).collect();
    let has = |names: &[&str]| words.iter().any(|w| names.contains(&w.as_str()));
    if has(&["reverb"]) {
        "reverb"
    } else if has(&["delay"]) {
        "delay"
    } else if has(&["dynamics", "compressor", "limiter", "gate", "expander", "transient", "de", "deesser", "de-esser"]) {
        "dynamics"
    } else if has(&["eq", "equalizer", "filter"]) {
        "eq"
    } else if has(&["distortion", "saturation", "saturator", "tape", "amp", "tube", "console", "lofi", "bitcrusher"]) {
        "color"
    } else if has(&["modulation", "chorus", "flanger", "phaser", "tremolo", "vibrato", "rotary", "ensemble", "pitch", "shifter", "doubler"]) {
        "modulation"
    } else if has(&["analyzer", "tools", "utility", "mixing", "spatial", "surround", "up-downmix", "restoration"]) {
        "utility"
    } else {
        "other"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn effect_ids_name_the_format_and_the_plugin() {
        assert_eq!(Format::Vst3.effect_id("ABC"), "vst3:ABC");
        assert_eq!(Format::parse_effect_id("clap:com.example.verb"), Some((Format::Clap, "com.example.verb")));
        assert_eq!(Format::parse_effect_id("plate"), None);
        assert_eq!(Format::parse_effect_id("vst3:"), None);
    }

    #[test]
    fn requests_and_events_are_one_json_object_each() {
        let request = Request { id: 7, command: Command::SetParams { values: vec![ParamSet { param: "Mix".into(), value: Some(30.0), text: None }] } };
        let line = serde_json::to_string(&request).unwrap();
        assert_eq!(line, r#"{"id":7,"cmd":"setParams","values":[{"param":"Mix","value":30.0}]}"#);
        let back: Request = serde_json::from_str(&line).unwrap();
        assert!(matches!(back.command, Command::SetParams { .. }));
        let event = serde_json::to_string(&Event::Latency { samples: 64 }).unwrap();
        assert_eq!(event, r#"{"event":"latency","samples":64}"#);
    }

    #[test]
    fn categories_come_from_what_the_plugin_says_it_is() {
        let of = |f: &[&str]| category_of(&f.iter().map(|s| s.to_string()).collect::<Vec<_>>());
        assert_eq!(of(&["Fx|Reverb"]), "reverb");
        assert_eq!(of(&["audio-effect", "compressor", "stereo"]), "dynamics");
        assert_eq!(of(&["Fx|EQ"]), "eq");
        assert_eq!(of(&["Fx|Distortion"]), "color");
        assert_eq!(of(&["audio-effect", "chorus"]), "modulation");
        assert_eq!(of(&["Fx"]), "other");
    }
}
