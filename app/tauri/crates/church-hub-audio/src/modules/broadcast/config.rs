//! The broadcast mix's setup, as the server sends it (`broadcast.start`, `broadcast.apply`): channels (one per
//! microphone or line on the console's USB card or another), groups, effects buses and the master, each with an ordered
//! chain of inserts (Host FX's built-in effects), plus detection, profiles and the output. The server owns it and
//! saves it; the engine keeps nothing across restarts.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const MAX_CHANNELS: usize = 32;
/// Sound cards a mix takes its inputs from: the master and up to seven more.
pub const MAX_CARDS: usize = 8;
pub const MAX_GROUPS: usize = 8;
pub const FX_SENDS: usize = 4;
pub const MAX_INSERTS: usize = 8;
/// At or below this a fader or send is off.
pub const OFF_DB: f32 = -90.0;
/// A rule's target that means "the detected mode decides".
pub const AUTO: &str = "auto";

/// The mixer part of a channel, in signal order around its inserts: trim, polarity and delay before them; fader,
/// pan, group and sends after.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct StripParams {
    pub trim_db: f32,
    pub invert: bool,
    /// Time alignment (a room mic far from the stage), on top of latency compensation.
    pub delay_ms: f32,
    pub fader_db: f32,
    /// −1 left … +1 right.
    pub pan: f32,
    pub group: u8,
    /// Post-fader sends to the effects buses, dB (OFF_DB or lower: off).
    pub sends_db: [f32; FX_SENDS],
}

impl Default for StripParams {
    fn default() -> Self {
        Self {
            trim_db: 0.0,
            invert: false,
            delay_ms: 0.0,
            fader_db: 0.0,
            pan: 0.0,
            group: 0,
            sends_db: [OFF_DB; FX_SENDS],
        }
    }
}

/// One effect in a chain: a Host FX effect by id (`fx::IDS`), with its preset and parameters.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct InsertConfig {
    pub id: String,
    pub effect: String,
    pub preset: Option<String>,
    pub params: BTreeMap<String, f32>,
    pub bypass: bool,
    /// Keyed from this group's signal (index), for effects with a key input: the room mic ducked under the singers.
    pub key_group: Option<u8>,
}

/// When a channel is on air.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum Follow {
    /// Open while the console channels taking this input are unmuted.
    #[default]
    Console,
    AlwaysOn,
    AlwaysOff,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ChannelConfig {
    pub name: String,
    /// The card `source` counts on: 0 the console's, which the mix runs on; from 1 on, the extra cards in the order
    /// `broadcast.start` and `apply` give them.
    pub card: u8,
    /// The card's input feeding it (1-based) live; a track (1-based) offline, for the console's card only.
    pub source: u16,
    pub follow: Follow,
    pub strip: StripParams,
    pub inserts: Vec<InsertConfig>,
}

impl Default for ChannelConfig {
    fn default() -> Self {
        Self {
            name: String::new(),
            card: 0,
            source: 1,
            follow: Follow::Console,
            strip: StripParams::default(),
            inserts: Vec::new(),
        }
    }
}

/// A stereo bus: a group, an effects return or the master.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct BusConfig {
    pub name: String,
    pub fader_db: f32,
    pub inserts: Vec<InsertConfig>,
}

/// What the detection decides from the microphones' levels and the room mic's sound.
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize, Default,
)]
#[serde(rename_all = "camelCase")]
pub enum Mode {
    /// Nothing clear yet (a mode holds through pauses, so only before the first decision).
    #[default]
    Quiet,
    /// Someone speaks at a speech mic.
    Speech,
    /// The team sings or plays.
    Song,
    /// Speech only the room mics hear: a prayer or a word from the seats.
    Prayer,
}

/// Which channels play which part, and how clear a part must be before the mode changes. Levels are dB above each
/// channel's own quiet level (what it hears when nobody is near it, learned as it runs).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct DetectConfig {
    pub enabled: bool,
    pub speech: Vec<String>,
    pub team: Vec<String>,
    pub room: Vec<String>,
    /// A song: the team's two hottest channels this far above their quiet level…
    pub team_db: f32,
    /// …or this far while the room mic hears music.
    pub team_music_db: f32,
    /// Speech or prayer: the speech or room mic at least this far above its quiet level.
    pub active_db: f32,
    /// How long a new mode must hold before the mix follows it.
    pub hold_s: f32,
}

impl Default for DetectConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            speech: Vec::new(),
            team: Vec::new(),
            room: Vec::new(),
            team_db: 25.0,
            team_music_db: 15.0,
            active_db: 15.0,
            hold_s: 6.0,
        }
    }
}

/// Channels on air and insert settings for one situation (a song, a prayer, a camera scene). What it doesn't name
/// stays as the mix has it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Profile {
    pub name: String,
    pub channels: Vec<ProfileChannel>,
    pub inserts: Vec<ProfileInsert>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ProfileChannel {
    pub name: String,
    /// Off keeps the channel off air whatever the console does; on leaves it to the console.
    pub on: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ProfileInsert {
    /// The channel or bus, by name.
    pub at: String,
    /// The insert's id in that chain.
    pub insert: String,
    pub params: BTreeMap<String, f32>,
    pub bypass: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ProfileRules {
    /// OBS program scene → profile name (or `AUTO`: the detected mode decides).
    pub scenes: BTreeMap<String, String>,
    /// Detected mode → profile name.
    pub modes: BTreeMap<Mode, String>,
}

/// Where the finished mix goes: a local feed OBS reads with a Media Source (`obs`), Church Hub's own stream
/// engine (`relay`), or nowhere (`none`: meters and recordings only).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum Target {
    Obs,
    Relay,
    #[default]
    None,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct OutputConfig {
    pub target: Target,
    /// The feed's port on this computer.
    pub port: u16,
    /// Of the relay's AAC; OBS gets the sound uncompressed.
    pub bitrate_kbps: u32,
    /// The card's inputs carrying the backup (the console's main mix): one (mono) or two; none: no backup.
    pub backup: Vec<u16>,
}

impl Default for OutputConfig {
    fn default() -> Self {
        Self {
            target: Target::None,
            port: 0,
            bitrate_kbps: 192,
            backup: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct BroadcastConfig {
    pub channels: Vec<ChannelConfig>,
    pub groups: Vec<BusConfig>,
    /// Effects buses: fed by the channels' sends, returned into the master.
    pub fx: Vec<BusConfig>,
    pub master: BusConfig,
    /// The loudness the meters and reports compare against (LUFS integrated).
    pub target_lufs: f32,
    pub detect: DetectConfig,
    pub profiles: Vec<Profile>,
    pub rules: ProfileRules,
    pub output: OutputConfig,
}

impl Default for BroadcastConfig {
    fn default() -> Self {
        Self {
            channels: Vec::new(),
            groups: ["Speech", "Vocals", "Instruments", "Room"]
                .iter()
                .map(|n| BusConfig {
                    name: (*n).into(),
                    ..Default::default()
                })
                .collect(),
            fx: Vec::new(),
            master: BusConfig {
                name: "Master".into(),
                ..Default::default()
            },
            target_lufs: -16.0,
            detect: DetectConfig::default(),
            profiles: Vec::new(),
            rules: ProfileRules::default(),
            output: OutputConfig::default(),
        }
    }
}

impl BroadcastConfig {
    /// Every bus, in node order: groups, effects buses, master.
    pub fn buses(&self) -> impl Iterator<Item = &BusConfig> {
        self.groups.iter().chain(&self.fx).chain([&self.master])
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.channels.len() > MAX_CHANNELS {
            return Err(format!("At most {MAX_CHANNELS} broadcast channels"));
        }
        if self.groups.is_empty() || self.groups.len() > MAX_GROUPS {
            return Err(format!("Between 1 and {MAX_GROUPS} groups"));
        }
        if self.fx.len() > FX_SENDS {
            return Err(format!("At most {FX_SENDS} effects buses"));
        }
        for (i, c) in self.channels.iter().enumerate() {
            if c.name.trim().is_empty() {
                return Err(format!("Channel {} has no name", i + 1));
            }
            if self.channels[..i].iter().any(|o| o.name == c.name) {
                return Err(format!("Two channels are named \"{}\"", c.name));
            }
            if c.source == 0 {
                return Err(format!("Channel \"{}\": sources are 1-based", c.name));
            }
            if usize::from(c.card) >= MAX_CARDS {
                return Err(format!(
                    "Channel \"{}\": no card {}, a mix takes at most {MAX_CARDS} sound cards (0 to {})",
                    c.name,
                    c.card,
                    MAX_CARDS - 1
                ));
            }
            if c.strip.group as usize >= self.groups.len() {
                return Err(format!(
                    "Channel \"{}\": no group {}",
                    c.name, c.strip.group
                ));
            }
        }
        let chains = self
            .channels
            .iter()
            .map(|c| (&c.name, &c.inserts))
            .chain(self.buses().map(|b| (&b.name, &b.inserts)));
        for (name, inserts) in chains {
            validate_chain(name, inserts, self.groups.len())?;
        }
        let known = |name: &String| {
            self.channels.iter().any(|c| &c.name == name) || self.buses().any(|b| &b.name == name)
        };
        let detect = &self.detect;
        for name in detect.speech.iter().chain(&detect.team).chain(&detect.room) {
            if !self.channels.iter().any(|c| &c.name == name) {
                return Err(format!("Detection: no channel \"{name}\""));
            }
        }
        for p in &self.profiles {
            if let Some(c) = p
                .channels
                .iter()
                .find(|c| !self.channels.iter().any(|ch| ch.name == c.name))
            {
                return Err(format!("Profile \"{}\": no channel \"{}\"", p.name, c.name));
            }
            if let Some(i) = p.inserts.iter().find(|i| !known(&i.at)) {
                return Err(format!(
                    "Profile \"{}\": no channel or bus \"{}\"",
                    p.name, i.at
                ));
            }
            let timing = p.inserts.iter().find_map(|i| {
                i.params.keys().find(|id| {
                    super::graph::chain::LATENCY_PARAMS
                        .iter()
                        .any(|(_, p)| p == id)
                })
            });
            if let Some(id) = timing {
                return Err(format!(
                    "Profile \"{}\": \"{id}\" sets a delay, which only the setup can change",
                    p.name
                ));
            }
        }
        let profile = |name: &String| name == AUTO || self.profiles.iter().any(|p| &p.name == name);
        for name in self.rules.scenes.values().chain(self.rules.modes.values()) {
            if !profile(name) {
                return Err(format!("Rules: no profile \"{name}\""));
            }
        }
        let out = &self.output;
        if out.backup.len() > 2 || out.backup.contains(&0) {
            return Err(
                "Output: the backup is one or two of the card's inputs, numbered from 1".into(),
            );
        }
        if out.target != Target::None && out.port == 0 {
            return Err("Output: a feed needs a port".into());
        }
        if !(32..=512).contains(&out.bitrate_kbps) {
            return Err("Output: the bitrate is 32-512 kbps".into());
        }
        Ok(())
    }
}

fn validate_chain(name: &str, inserts: &[InsertConfig], groups: usize) -> Result<(), String> {
    if inserts.len() > MAX_INSERTS {
        return Err(format!("\"{name}\": at most {MAX_INSERTS} inserts"));
    }
    for (i, insert) in inserts.iter().enumerate() {
        if insert.id.is_empty() || inserts[..i].iter().any(|o| o.id == insert.id) {
            return Err(format!("\"{name}\": every insert needs an id of its own"));
        }
        if !church_hub_hostfx::fx::IDS.contains(&insert.effect.as_str()) {
            return Err(format!("\"{name}\": no effect \"{}\"", insert.effect));
        }
        if insert.key_group.is_some_and(|g| g as usize >= groups) {
            return Err(format!(
                "\"{name}\": no group to key \"{}\" from",
                insert.id
            ));
        }
    }
    Ok(())
}
