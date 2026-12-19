//! Which profile is active and what it does. The choice: one set by hand first, else the OBS program scene's rule,
//! else (a scene with no rule, or one set to `auto`) the rule for the mode the detection hears. A channel the
//! profile turns off stays off air whatever the console does. Its insert settings are laid over the mix while it is
//! active and never saved: when the profile changes, what the old one set goes back to the setup's values first.

use super::config::{BroadcastConfig, InsertConfig, Mode, Profile, AUTO};
use super::graph::chain;
use super::graph::InsertHandle;
use super::node::Node;
use serde::Serialize;
use std::sync::atomic::Ordering;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum By {
    Manual,
    Scene,
    Mode,
}

/// The active profile and why, or none.
pub fn resolve<'a>(
    config: &'a BroadcastConfig,
    manual: Option<&str>,
    scene: Option<&str>,
    mode: Mode,
) -> Option<(&'a Profile, By)> {
    let find = |name: &str| config.profiles.iter().find(|p| p.name == name);
    if let Some(profile) = manual.and_then(find) {
        return Some((profile, By::Manual));
    }
    if let Some(target) = scene.and_then(|s| config.rules.scenes.get(s)) {
        if target != AUTO {
            return find(target).map(|p| (p, By::Scene));
        }
    }
    if !config.detect.enabled {
        return None;
    }
    config
        .rules
        .modes
        .get(&mode)
        .and_then(|name| find(name))
        .map(|p| (p, By::Mode))
}

/// Whether the profile lets this channel on air (the console still decides within that).
pub fn allows(profile: Option<&Profile>, channel: &str) -> bool {
    profile
        .and_then(|p| p.channels.iter().find(|c| c.name == channel))
        .is_none_or(|c| c.on)
}

/// A channel or bus by name.
pub fn node_named(config: &BroadcastConfig, name: &str) -> Option<Node> {
    if let Some(i) = config.channels.iter().position(|c| c.name == name) {
        return Some(Node::Channel { index: i as u16 });
    }
    if let Some(i) = config.groups.iter().position(|b| b.name == name) {
        return Some(Node::Group { index: i as u8 });
    }
    if let Some(i) = config.fx.iter().position(|b| b.name == name) {
        return Some(Node::Fx { index: i as u8 });
    }
    (config.master.name == name).then_some(Node::Master)
}

/// A node's inserts in the setup.
pub fn saved_inserts(config: &BroadcastConfig, node: Node) -> &[InsertConfig] {
    match node {
        Node::Channel { index } => &config.channels[index as usize].inserts,
        Node::Group { index } => &config.groups[index as usize].inserts,
        Node::Fx { index } => &config.fx[index as usize].inserts,
        Node::Master => &config.master.inserts,
    }
}

/// Puts back the setup's values for whatever `previous` set, then lays `next`'s settings over the live inserts.
/// Returns what couldn't be found (an insert removed since the profile was made), to report.
pub fn switch(
    config: &BroadcastConfig,
    handles: &[InsertHandle],
    previous: Option<&Profile>,
    next: Option<&Profile>,
) -> Vec<String> {
    let find = |at: &str, insert: &str| {
        let node = node_named(config, at)?;
        let handle = handles.iter().find(|h| h.node == node && h.id == insert)?;
        let saved = saved_inserts(config, node)
            .iter()
            .find(|i| i.id == insert)?;
        Some((handle, saved))
    };
    if let Some(p) = previous {
        for setting in &p.inserts {
            if let Some((handle, saved)) = find(&setting.at, &setting.insert) {
                chain::update(&handle.shared, handle.info, saved);
            }
        }
    }
    let mut missing = Vec::new();
    if let Some(p) = next {
        for setting in &p.inserts {
            let Some((handle, _)) = find(&setting.at, &setting.insert) else {
                missing.push(format!("{} / {}", setting.at, setting.insert));
                continue;
            };
            for (id, value) in &setting.params {
                if let Some(i) = handle.shared.params.index_of(id) {
                    handle.shared.params.set(i, *value);
                }
            }
            if let Some(bypass) = setting.bypass {
                handle.shared.bypass.store(bypass, Ordering::Relaxed);
            }
        }
    }
    missing
}
