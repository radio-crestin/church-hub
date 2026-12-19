//! The actions' arguments, as the server sends them.

use super::config::BroadcastConfig;
use super::node::{Node, Stage};
use super::offline::playback::PlayJob;
use super::offline::render::job::RenderJob;
use serde::Deserialize;
use std::path::PathBuf;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct StartArgs {
    pub device_id: String,
    #[serde(default)]
    pub sample_rate: Option<u32>,
    #[serde(default)]
    pub buffer_frames: Option<u32>,
    pub config: BroadcastConfig,
    /// The bundled ffmpeg, for the feeds; none: no output.
    #[serde(default)]
    pub ffmpeg_path: Option<PathBuf>,
    #[serde(default)]
    pub ort_lib_path: Option<PathBuf>,
    #[serde(default)]
    pub model_path: Option<PathBuf>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApplyArgs {
    pub config: BroadcastConfig,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ConsoleState {
    pub source: u16,
    pub open: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ConsoleArgs {
    pub states: Vec<ConsoleState>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SceneArgs {
    pub scene: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProfileArgs {
    pub profile: Option<String>,
}

#[derive(Deserialize, PartialEq, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub enum SoloMode {
    Pfl,
    Afl,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SoloArgs {
    #[serde(default)]
    pub node: Option<Node>,
    #[serde(default)]
    pub on: Option<bool>,
    #[serde(default)]
    pub exclusive: Option<bool>,
    #[serde(default)]
    pub clear: Option<bool>,
    #[serde(default)]
    pub mode: Option<SoloMode>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MetersArgs {
    pub on: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct InsertParamsArgs {
    pub node: Node,
    pub insert: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DiagnoseArgs {
    pub channel: usize,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RecordArgs {
    pub node: Node,
    #[serde(default = "output_stage")]
    pub stage: Stage,
    pub seconds: f32,
    pub path: PathBuf,
}

fn output_stage() -> Stage {
    Stage::Output
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PlayArgs {
    pub job: PlayJob,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RenderArgs {
    pub job: RenderJob,
    /// The render's folder (excerpts go here) and the master's file.
    pub dir: PathBuf,
    pub out: PathBuf,
}

#[derive(Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum OnAir {
    Mix,
    Backup,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct OnAirArgs {
    pub on_air: OnAir,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FeedDropArgs {
    pub feed: String,
}
