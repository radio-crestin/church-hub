//! The control side's picture of the running mix: the setup, the inserts of the graph that plays, and the live
//! state that decides which channels are on air (console follow, the profile and why). Shared with the builder
//! thread behind one lock; the mix thread never takes it.

use super::config::{BroadcastConfig, Follow, Mode};
use super::graph::InsertHandle;
use super::layout::Layout;
use super::node::Node;
use super::profile::{self, By};
use super::run::commands::Command;
use crate::out::Out;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc::Sender;
use std::sync::Arc;
use std::time::Instant;

pub struct Model {
    pub config: BroadcastConfig,
    pub inserts: Vec<InsertHandle>,
    /// The cards the running graph takes its inputs from, and those of the graph being built, if one is.
    pub layout: Layout,
    pub building: Option<Layout>,
    /// Samples from a card input to the mix's output; the output thread reads it to line the backup up.
    pub latency: Arc<AtomicUsize>,
    /// Each channel on air or not, as last sent to the mix thread.
    pub opens: Vec<bool>,
    /// The console's state per input of its card (1-based): open (unmuted) or not; missing: unknown, taken as open.
    pub console: BTreeMap<u16, bool>,
    pub scene: Option<String>,
    pub manual: Option<String>,
    pub mode: Mode,
    pub mode_since: Instant,
    /// The profile in force and why (what `switch` laid over the inserts).
    pub active: Option<(String, By)>,
    /// The recording playing into the mix, by name: it decides the opening of the console card's channels meanwhile.
    pub playing: Option<String>,
    /// What the monitor point solos (never saved), and whether after the fader.
    pub solo: Vec<Node>,
    pub solo_afl: bool,
    /// Counts the structural changes asked for: a build that finishes after a newer one was asked for is dropped.
    pub generation: u64,
    pub commands: Sender<Command>,
    pub out: Out,
}

impl Model {
    pub fn latency_frames(&self) -> usize {
        self.latency.load(Ordering::Relaxed)
    }

    /// Whether channel `c` is on air: its follow mode and the console, within what the profile allows.
    pub fn should_open(&self, c: usize) -> bool {
        let Some(channel) = self.config.channels.get(c) else {
            return false;
        };
        let follow = match channel.follow {
            Follow::AlwaysOn => true,
            Follow::AlwaysOff => false,
            Follow::Console => self.console_open(c).unwrap_or(true),
        };
        follow && profile::allows(self.active_profile(), &channel.name)
    }

    /// Whether the console has channel `c` open; none while it hasn't said, or for a card it knows nothing of.
    pub fn console_open(&self, c: usize) -> Option<bool> {
        let channel = self.config.channels.get(c).filter(|c| c.card == 0)?;
        self.console.get(&channel.source).copied()
    }

    /// The cards of the last setup asked for, running or about to.
    pub fn newest_layout(&self) -> &Layout {
        self.building.as_ref().unwrap_or(&self.layout)
    }

    /// Whether the graph that runs, or the one being built, takes inputs from this extra card.
    pub fn takes_card(&self, key: u64) -> bool {
        let layouts = [Some(&self.layout), self.building.as_ref()];
        layouts.iter().flatten().any(|l| l.card(key).is_some())
    }

    pub fn active_profile(&self) -> Option<&super::config::Profile> {
        let (name, _) = self.active.as_ref()?;
        self.config.profiles.iter().find(|p| &p.name == name)
    }

    /// Sends the channels whose on-air state changed (all of them with `all`).
    pub fn sync_opens(&mut self, all: bool) {
        let channels = self.config.channels.len();
        self.opens.resize(channels, false);
        for c in 0..channels {
            if self.playing.is_some() && self.config.channels[c].card == 0 {
                continue;
            }
            let open = self.should_open(c);
            if all || open != self.opens[c] {
                self.opens[c] = open;
                let _ = self.commands.send(Command::Open(c, open));
            }
        }
    }

    /// Resolves the profile again (after a scene, a mode, a manual choice or a setup change) and, when it changed,
    /// puts the old one's settings back and lays the new one's over the inserts. `force`: lay it again anyway (the
    /// inserts were just set to the setup's values).
    pub fn resolve_profile(&mut self, force: bool) {
        let next = profile::resolve(
            &self.config,
            self.manual.as_deref(),
            self.scene.as_deref(),
            self.mode,
        )
        .map(|(p, by)| (p.name.clone(), by));
        if next == self.active && !force {
            return;
        }
        let previous = self.active_profile().cloned();
        let next_profile = next
            .as_ref()
            .and_then(|(name, _)| self.config.profiles.iter().find(|p| &p.name == name))
            .cloned();
        let missing = profile::switch(
            &self.config,
            &self.inserts,
            previous.as_ref(),
            next_profile.as_ref(),
        );
        for m in missing {
            self.event("profile", format!("Profile setting not found: {m}"));
        }
        if next != self.active {
            let message = match &next {
                Some((name, by)) => format!("Profile {name} ({})", by_word(*by)),
                None => "No profile".to_string(),
            };
            self.active = next;
            self.event("profile", message);
            self.out.event(
                "broadcast.state",
                json!({ "profile": self.profile_status() }),
            );
        }
        self.sync_opens(false);
    }

    pub fn profile_status(&self) -> Value {
        json!({
            "active": self.active.as_ref().map(|(n, _)| n),
            "by": self.active.as_ref().map(|(_, by)| by),
            "scene": self.scene,
            "manual": self.manual,
        })
    }

    pub fn event(&self, kind: &str, message: String) {
        self.out.event(
            "broadcast.event",
            json!({ "at": now_ms(), "kind": kind, "message": message }),
        );
    }
}

fn by_word(by: By) -> &'static str {
    match by {
        By::Manual => "set by hand",
        By::Scene => "OBS scene",
        By::Mode => "heard",
    }
}

pub fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}
