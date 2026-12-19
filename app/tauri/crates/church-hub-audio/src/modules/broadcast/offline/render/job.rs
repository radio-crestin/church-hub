//! What `broadcast.render` is given: a recording's tracks, the mix to run them through, and what to measure.

use super::super::super::config::BroadcastConfig;
use serde::Deserialize;
use std::collections::BTreeMap;
use std::path::PathBuf;

/// From `at` (seconds into the recording) on, exactly these channels (by name, any case) are open: what the
/// console's mutes did during the recording.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NamedCue {
    pub at: f64,
    pub open: Vec<String>,
}

/// A stretch of the recording to measure.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Span {
    pub name: String,
    pub start: f64,
    pub end: f64,
    /// Measure the speech-to-pause ratio too (a spoken part).
    #[serde(default)]
    pub speech: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RenderJob {
    /// The recording's tracks, in order: a channel's `source` is its 1-based position here (a multichannel file
    /// counts as its channels' average). A source past the last track is silent.
    pub tracks: Vec<PathBuf>,
    /// Gain per track before the mix (to match today's preamp gains), dB.
    #[serde(default)]
    pub track_trims_db: Vec<f32>,
    pub mix: BroadcastConfig,
    pub timeline: Vec<NamedCue>,
    /// Render only this stretch (seconds); default: the whole recording.
    #[serde(default)]
    pub start: Option<f64>,
    #[serde(default)]
    pub end: Option<f64>,
    /// Parts measured over their whole length.
    #[serde(default)]
    pub parts: Vec<Span>,
    /// Short excerpts, measured and written as `<name>.wav` into the render's folder, to listen to.
    #[serde(default)]
    pub excerpts: Vec<Span>,
    /// Every insert's meters this often (seconds) into the report's trace; 0: none.
    #[serde(default = "one_second")]
    pub trace_seconds: f64,
    /// Run the mix's detection and profiles as live (the timeline still stands in for the console's mutes).
    #[serde(default)]
    pub detect: bool,
    /// The OBS program scene the profiles see.
    #[serde(default)]
    pub scene: Option<String>,
    /// Quiet levels remembered from earlier (channel name → dB), as the live mix keeps them.
    #[serde(default)]
    pub quiet_levels: BTreeMap<String, f32>,
}

fn one_second() -> f64 {
    1.0
}

impl RenderJob {
    /// What can be refused before a sample is read.
    pub fn validate(&self) -> Result<(), String> {
        if self.tracks.is_empty() {
            return Err("No tracks".into());
        }
        if let Some(bad) = self.excerpts.iter().find(|e| !plain_name(&e.name)) {
            return Err(format!(
                "Excerpt \"{}\": its name must be a plain file name",
                bad.name
            ));
        }
        if let Some(bad) = self
            .parts
            .iter()
            .chain(&self.excerpts)
            .find(|s| s.end <= s.start)
        {
            return Err(format!("\"{}\" ends before it starts", bad.name));
        }
        let names: Vec<String> = self
            .mix
            .channels
            .iter()
            .map(|c| c.name.to_lowercase())
            .collect();
        for name in self.timeline.iter().flat_map(|c| &c.open) {
            if !names.contains(&name.to_lowercase()) {
                return Err(format!(
                    "The timeline opens \"{name}\", which isn't a broadcast channel"
                ));
            }
        }
        self.mix.validate()
    }
}

/// An excerpt's name becomes `<name>.wav` in the render's folder: a plain file name only, nothing that reaches
/// outside it.
pub fn plain_name(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with('.')
        && !name.contains(['/', '\\', ':'])
        && std::path::Path::new(name)
            .file_name()
            .and_then(|f| f.to_str())
            == Some(name)
}
