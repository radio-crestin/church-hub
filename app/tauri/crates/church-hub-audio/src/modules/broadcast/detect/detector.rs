//! Tells speech, songs and prayer apart from what the microphones hear, with no model: how far each role's channels
//! sit above their own quiet level, and whether the room mic hears music. A song wins when the team's two hottest
//! channels are far above their quiet level (or less far while the room mic hears music): the speech mics hear the
//! singing too. Otherwise the speech mics against the room mics decide speech or prayer. A new mode must hold for
//! `hold_s` before the mix follows; pauses keep the mode.

use super::floor::{Floor, QUANTILE};
use super::room_ear::RoomEar;
use crate::modules::broadcast::config::{DetectConfig, Mode};
use serde::Serialize;
use std::collections::BTreeMap;

/// A level every 100 ms, and a decision every 2 s on the loud end of its 20 levels (speech has gaps).
const WINDOW_LEVELS: usize = 20;
const WINDOW_S: f32 = 2.0;
/// A minute of listening before the first decision, so the quiet levels mean something.
const WARMUP_WINDOWS: u32 = 30;
/// Below any microphone's own noise: nothing comes from its card.
const GONE_DB: f32 = -120.0;
/// How far back the quiet levels look.
const FLOOR_MEMORY_S: f32 = 1800.0;
/// A remembered quiet level counts as this many windows (10 minutes) of listening.
const SEED_WINDOWS: f32 = 300.0;

#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Scores {
    /// dB above their quiet level: the team's two hottest channels (mean), the hottest speech mic, the hottest room
    /// mic.
    pub team: f32,
    pub speech: f32,
    pub room: f32,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectStatus {
    pub mode: Mode,
    pub scores: Scores,
    pub room_music: bool,
    /// The room mic furthest above its quiet level, by name.
    pub best_room: Option<String>,
    /// Still learning the quiet levels: no decision yet.
    pub warming_up: bool,
}

/// One channel the detector listens to: its name and its column in the frames it is given.
pub struct Listened {
    pub name: String,
    pub column: usize,
    /// On an extra card, which may be gone: the silence it leaves is no quiet level.
    pub may_be_gone: bool,
}

pub struct Detector {
    config: DetectConfig,
    channels: Vec<Listened>,
    speech: Vec<usize>,
    team: Vec<usize>,
    room: Vec<usize>,
    sums: Vec<f64>,
    frames: usize,
    level_frames: usize,
    levels: Vec<[f32; WINDOW_LEVELS]>,
    level_count: usize,
    floors: Vec<Floor>,
    ears: Vec<RoomEar>,
    window_db: Vec<f32>,
    windows: u32,
    candidate: Mode,
    candidate_windows: u32,
    pub status: DetectStatus,
}

impl Detector {
    pub fn new(config: &DetectConfig, channels: Vec<Listened>, sample_rate: f32) -> Self {
        let find = |names: &[String]| -> Vec<usize> {
            names
                .iter()
                .filter_map(|n| channels.iter().position(|c| &c.name == n))
                .collect()
        };
        let (speech, team, room) = (find(&config.speech), find(&config.team), find(&config.room));
        let n = channels.len();
        Self {
            config: config.clone(),
            speech,
            team,
            ears: room.iter().map(|_| RoomEar::new(sample_rate)).collect(),
            room,
            sums: vec![0.0; n],
            frames: 0,
            level_frames: (sample_rate / 10.0) as usize,
            levels: vec![[0.0; WINDOW_LEVELS]; n],
            level_count: 0,
            floors: (0..n).map(|_| Floor::new()).collect(),
            window_db: vec![-120.0; n],
            windows: 0,
            candidate: Mode::Quiet,
            candidate_windows: 0,
            status: DetectStatus {
                warming_up: true,
                ..Default::default()
            },
            channels,
        }
    }

    /// Each channel's quiet level (dB) as learned so far, by name: kept for the next detector. One never heard has
    /// none.
    pub fn quiet_levels(&self) -> BTreeMap<String, f32> {
        self.channels
            .iter()
            .zip(&self.floors)
            .filter(|(_, f)| f.heard())
            .map(|(c, f)| (c.name.clone(), f.quantile(QUANTILE)))
            .collect()
    }

    /// Starts from quiet levels an earlier detector learned. With every channel known, it decides from the first
    /// window instead of listening for a minute first.
    pub fn remember(&mut self, levels: &BTreeMap<String, f32>) {
        let mut all = !self.channels.is_empty();
        for (c, floor) in self.channels.iter().zip(&mut self.floors) {
            match levels.get(&c.name) {
                Some(db) => floor.seed(*db, SEED_WINDOWS),
                None => all = false,
            }
        }
        if all {
            self.windows = self.windows.max(WARMUP_WINDOWS - 1);
        }
    }

    /// The 2 s windows decided so far.
    pub fn windows(&self) -> u32 {
        self.windows
    }

    /// Interleaved frames, `width` columns wide. Returns the new mode when it changes.
    pub fn push(&mut self, frames: &[f32], width: usize) -> Option<Mode> {
        let mut changed = None;
        for frame in frames.chunks_exact(width) {
            for (c, listened) in self.channels.iter().enumerate() {
                let x = frame[listened.column];
                self.sums[c] += f64::from(x * x);
            }
            for (ear, &c) in self.ears.iter_mut().zip(&self.room) {
                ear.push(std::iter::once(frame[self.channels[c].column]));
            }
            self.frames += 1;
            if self.frames == self.level_frames {
                changed = self.level().or(changed);
            }
        }
        changed
    }

    fn level(&mut self) -> Option<Mode> {
        for (c, s) in self.sums.iter_mut().enumerate() {
            self.levels[c][self.level_count] =
                (10.0 * (*s / self.frames as f64 + 1e-15).log10()) as f32;
            *s = 0.0;
        }
        self.frames = 0;
        self.level_count += 1;
        if self.level_count < WINDOW_LEVELS {
            return None;
        }
        self.level_count = 0;
        self.window()
    }

    fn window(&mut self) -> Option<Mode> {
        let decay = (-WINDOW_S / FLOOR_MEMORY_S).exp();
        for (c, levels) in self.levels.iter_mut().enumerate() {
            levels.sort_unstable_by(|a, b| a.total_cmp(b));
            self.window_db[c] = levels[WINDOW_LEVELS * 9 / 10];
            if !(self.channels[c].may_be_gone && self.window_db[c] < GONE_DB) {
                self.floors[c].add(self.window_db[c], decay);
            }
        }
        self.windows += 1;
        let above = |c: usize| self.window_db[c] - self.floors[c].quantile(QUANTILE);
        let mut hottest = [f32::MIN; 2];
        for &c in &self.team {
            let v = above(c);
            if v > hottest[0] {
                hottest = [v, hottest[0]];
            } else if v > hottest[1] {
                hottest[1] = v;
            }
        }
        let team = match self.team.len() {
            0 => f32::MIN,
            1 => hottest[0],
            _ => (hottest[0] + hottest[1]) / 2.0,
        };
        let speech = self
            .speech
            .iter()
            .map(|&c| above(c))
            .fold(f32::MIN, f32::max);
        let best = (0..self.room.len())
            .max_by(|&a, &b| above(self.room[a]).total_cmp(&above(self.room[b])));
        let room = best.map_or(f32::MIN, |r| above(self.room[r]));
        let music = best.is_some_and(|r| self.ears[r].music);
        let shown = |v: f32| if v == f32::MIN { 0.0 } else { v };
        self.status.scores = Scores {
            team: shown(team),
            speech: shown(speech),
            room: shown(room),
        };
        self.status.room_music = music;
        self.status.best_room = best.map(|r| self.channels[self.room[r]].name.clone());
        if self.windows < WARMUP_WINDOWS {
            return None;
        }
        self.status.warming_up = false;
        let heard = self.heard(team, speech, room, music);
        self.hold(heard)
    }

    fn heard(&self, team: f32, speech: f32, room: f32, music: bool) -> Mode {
        let c = &self.config;
        if team > c.team_db || (music && team > c.team_music_db) {
            return Mode::Song;
        }
        let prayer = if music { f32::MIN } else { room };
        if speech >= prayer && speech > c.active_db {
            Mode::Speech
        } else if prayer > speech && prayer > c.active_db {
            Mode::Prayer
        } else {
            Mode::Quiet
        }
    }

    /// Pauses keep the mode; anything else must hold for `hold_s`.
    fn hold(&mut self, heard: Mode) -> Option<Mode> {
        if heard == Mode::Quiet || heard == self.status.mode {
            self.candidate = Mode::Quiet;
            self.candidate_windows = 0;
            return None;
        }
        if heard == self.candidate {
            self.candidate_windows += 1;
        } else {
            self.candidate = heard;
            self.candidate_windows = 1;
        }
        if self.candidate_windows as f32 * WINDOW_S < self.config.hold_s {
            return None;
        }
        self.status.mode = heard;
        self.candidate = Mode::Quiet;
        self.candidate_windows = 0;
        Some(heard)
    }
}
