//! Where in the mix: a channel, a group, an effects bus or the master (`{"kind":"channel","index":0}`,
//! `{"kind":"master"}`), and a stage of it (`"input"`, `{"after":n}`, `"output"`, `"monitor"`).

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum Node {
    /// A channel (0-based, in the setup's order): mono.
    Channel {
        index: u16,
    },
    /// A group bus: stereo.
    Group {
        index: u8,
    },
    /// An effects bus: stereo.
    Fx {
        index: u8,
    },
    Master,
}

impl Node {
    /// Its key in meter names (`ch:0`, `grp:1`, `fx:0`, `master`).
    pub fn key(&self) -> String {
        match self {
            Node::Channel { index } => format!("ch:{index}"),
            Node::Group { index } => format!("grp:{index}"),
            Node::Fx { index } => format!("fx:{index}"),
            Node::Master => "master".into(),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Stage {
    /// Before the inserts (a channel's: after trim, polarity and delay; a bus's: its sum).
    Input,
    /// After insert `n` (0-based).
    After(u8),
    /// After the fader (a channel's: and the on-air fade): what the next stage receives.
    Output,
    /// The master's only: what the monitor hears: the soloed strips while any is soloed, else the master.
    Monitor,
    /// A channel's only: after its inserts, before its fader and the on-air fade, on both sides as it is panned: what
    /// a person who checks it hears, on the air or not.
    #[serde(skip_deserializing)]
    Panned,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProbePoint {
    pub node: Node,
    pub stage: Stage,
}

impl ProbePoint {
    pub fn channels(&self) -> usize {
        match (self.node, self.stage) {
            (_, Stage::Monitor | Stage::Panned) => 2,
            (Node::Channel { .. }, _) => 1,
            _ => 2,
        }
    }
}
