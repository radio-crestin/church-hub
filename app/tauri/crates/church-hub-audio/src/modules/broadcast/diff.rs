//! Applying a new setup to the running mix: what changed only in values (strip settings, bus faders, insert
//! parameters, presets and bypass) goes to the mix as it plays, smoothed; anything else (channels, sources,
//! groups, effects buses, inserts added, removed or moved, a key group, a lookahead) needs a new graph.

use super::config::{BroadcastConfig, InsertConfig};
use super::graph::chain;
use super::model::Model;
use super::node::Node;
use super::run::commands::Command;

/// The two setups build different graphs.
pub fn structural(a: &BroadcastConfig, b: &BroadcastConfig) -> bool {
    let same_chain = |x: &[InsertConfig], y: &[InsertConfig]| {
        x.len() == y.len()
            && x.iter().zip(y).all(|(p, q)| {
                p.id == q.id
                    && p.effect == q.effect
                    && p.key_group == q.key_group
                    && chain::latency_settings(p) == chain::latency_settings(q)
            })
    };
    a.channels.len() != b.channels.len()
        || a.groups.len() != b.groups.len()
        || a.fx.len() != b.fx.len()
        || a.channels.iter().zip(&b.channels).any(|(x, y)| {
            (&x.name, x.card, x.source) != (&y.name, y.card, y.source)
                || !same_chain(&x.inserts, &y.inserts)
        })
        || a.buses()
            .zip(b.buses())
            .any(|(x, y)| x.name != y.name || !same_chain(&x.inserts, &y.inserts))
}

/// Sends the value changes of `next` (same structure as what runs) to the mix and the inserts, then takes it as
/// the setup.
pub fn apply_values(model: &mut Model, next: BroadcastConfig) {
    for (c, (old, new)) in model.config.channels.iter().zip(&next.channels).enumerate() {
        if old.strip != new.strip {
            let _ = model.commands.send(Command::Strip(c, new.strip));
        }
    }
    let buses = |config: &BroadcastConfig| -> Vec<(Node, f32)> {
        let groups = config
            .groups
            .iter()
            .enumerate()
            .map(|(i, b)| (Node::Group { index: i as u8 }, b.fader_db));
        let fx = config
            .fx
            .iter()
            .enumerate()
            .map(|(i, b)| (Node::Fx { index: i as u8 }, b.fader_db));
        groups
            .chain(fx)
            .chain([(Node::Master, config.master.fader_db)])
            .collect()
    };
    for ((node, old), (_, new)) in buses(&model.config).into_iter().zip(buses(&next)) {
        if old != new {
            let _ = model.commands.send(Command::BusFader(node, new));
        }
    }
    for handle in &model.inserts {
        let (Some(old), Some(new)) = (
            insert_at(&model.config, handle.node, &handle.id),
            insert_at(&next, handle.node, &handle.id),
        ) else {
            continue;
        };
        if old != new {
            chain::update(&handle.shared, handle.info, new);
        }
    }
    model.config = next;
}

fn insert_at<'a>(config: &'a BroadcastConfig, node: Node, id: &str) -> Option<&'a InsertConfig> {
    let inserts: &[InsertConfig] = match node {
        Node::Channel { index } => &config.channels.get(index as usize)?.inserts,
        Node::Group { index } => &config.groups.get(index as usize)?.inserts,
        Node::Fx { index } => &config.fx.get(index as usize)?.inserts,
        Node::Master => &config.master.inserts,
    };
    inserts.iter().find(|i| i.id == id)
}
