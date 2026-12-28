//! A running mix and whoever listens to a part of it, through changes of its setup, as the mix thread makes them.

use super::super::config::{BroadcastConfig, BusConfig, ChannelConfig, InsertConfig, StripParams};
use super::super::graph::probe::{Probe, ProbeReader};
use super::super::graph::Graph;
use super::super::layout::Layout;
use super::super::node::{Node, ProbePoint, Stage};
use super::inputs::{Frames, Inputs};
use super::mix_thread::BLOCK;
use super::next::Next;
use std::f32::consts::TAU;

const RATE: f32 = 48_000.0;
/// A tone at 0.25 on every input, a whole number of waves in 100 ms.
const HZ: f32 = 440.0;
const INPUTS: usize = 4;

struct Mix {
    graph: Box<Graph>,
    inputs: Inputs,
    at: usize,
}

impl Mix {
    /// Runs already, every channel on the air.
    fn new(config: &BroadcastConfig) -> Self {
        let mut mix = Self {
            graph: graph(config),
            inputs: Inputs::new(Layout::one_card(INPUTS)),
            at: 0,
        };
        mix.run(20);
        mix
    }

    fn block(&mut self) -> Vec<f32> {
        let from = self.at;
        self.at += BLOCK;
        let tone = |n: usize| ((n % 4_800) as f32 * HZ / RATE * TAU).sin() * 0.25;
        (from..self.at).flat_map(|n| [tone(n); INPUTS]).collect()
    }

    fn run(&mut self, blocks: usize) {
        for _ in 0..blocks {
            let block = self.block();
            let input = self.inputs.next(&block, 0);
            self.graph.process(input, INPUTS, BLOCK);
        }
    }

    fn change(&mut self, config: &BroadcastConfig) {
        let mut next = Next::new(graph(config), Layout::one_card(INPUTS));
        let block = self.block();
        assert_no_alloc::assert_no_alloc(|| {
            let input = self.inputs.next(&block, 0);
            self.graph.leave();
            self.graph.process(input, INPUTS, BLOCK);
            next.take_over(&mut self.graph, &mut self.inputs);
        });
    }

    fn listen(&mut self, node: Node, stage: Stage) -> ProbeReader {
        let (probe, reader) = Probe::new(1, ProbePoint { node, stage }, 48_000, 1.0);
        assert!(self.graph.add_probe(probe).is_ok());
        reader
    }
}

fn graph(config: &BroadcastConfig) -> Box<Graph> {
    let layout = Layout::one_card(INPUTS);
    let mut graph = Graph::build(config, &layout, RATE, BLOCK).unwrap();
    (0..config.channels.len()).for_each(|c| graph.jump_open(c, true));
    Box::new(graph)
}

fn setup(channels: u16) -> BroadcastConfig {
    BroadcastConfig {
        channels: (1..=channels)
            .map(|source| ChannelConfig {
                name: format!("Ch {source}"),
                source,
                ..Default::default()
            })
            .collect(),
        ..Default::default()
    }
}

fn bus(name: &str) -> BusConfig {
    BusConfig {
        name: name.into(),
        ..Default::default()
    }
}

fn heard(reader: &mut ProbeReader) -> Vec<f32> {
    let mut sound = Vec::new();
    reader.drain(&mut sound);
    sound
}

fn loudest(sound: &[f32]) -> f32 {
    sound.iter().fold(0.0, |m, x| m.max(x.abs()))
}

fn lookahead() -> InsertConfig {
    InsertConfig {
        id: "lim".into(),
        effect: "ss-limiter".into(),
        ..Default::default()
    }
}

const CHANNEL: fn(u16) -> Node = |index| Node::Channel { index };

#[test]
fn a_channel_is_heard_alone_whatever_its_fader_and_its_mute() {
    let mut config = setup(2);
    config.channels[1].strip = StripParams {
        fader_db: -90.0,
        pan: -1.0,
        ..Default::default()
    };
    let mut mix = Mix::new(&config);
    mix.graph.jump_open(1, false);
    let mut listener = mix.listen(CHANNEL(1), Stage::Panned);
    mix.run(4);
    let sound = heard(&mut listener);
    assert_eq!(sound.len(), 4 * 2 * BLOCK);
    let side = |c: usize| loudest(&sound.iter().skip(c).step_by(2).copied().collect::<Vec<_>>());
    assert!((side(0) - 0.25).abs() < 0.001, "left: {}", side(0));
    assert!(side(1) < 0.001, "panned to the left, right: {}", side(1));
}

#[test]
fn listening_to_parts_changes_nothing_of_what_goes_out() {
    let mut config = setup(3);
    config.channels[1].inserts.push(lookahead());
    let (mut quiet, mut listened) = (Mix::new(&config), Mix::new(&config));
    let nodes = (0..3).map(CHANNEL).chain([Node::Group { index: 0 }]);
    let mut listeners: Vec<_> = nodes
        .cycle()
        .take(12)
        .map(|node| {
            let bus = matches!(node, Node::Group { .. });
            listened.listen(node, if bus { Stage::Output } else { Stage::Panned })
        })
        .collect();
    let blocks = |mix: &mut Mix| {
        mix.run(10);
        mix.graph.output(BLOCK).to_vec()
    };
    assert_eq!(blocks(&mut quiet), blocks(&mut listened));
    for listener in &mut listeners {
        assert!(loudest(&heard(listener)) > 0.1);
    }
}

#[test]
fn a_part_is_followed_by_name_into_a_new_graph_without_a_gap_or_a_click() {
    let mut config = setup(2);
    config.groups = vec![bus("Band"), bus("Voices")];
    config.channels[1].strip.group = 1;
    let mut mix = Mix::new(&config);
    let mut channel = mix.listen(CHANNEL(1), Stage::Panned);
    let mut group = mix.listen(Node::Group { index: 1 }, Stage::Output);
    let mut master = mix.listen(Node::Master, Stage::Output);
    mix.run(4);

    // Both move to the first place, and everything waits longer for an insert that looks ahead.
    let mut next = config.clone();
    next.channels.swap(0, 1);
    next.channels[0].strip.group = 0;
    next.channels[1].strip.group = 1;
    next.groups.swap(0, 1);
    next.channels[1].inserts.push(lookahead());
    next.channels[1].strip.fader_db = -90.0;
    mix.change(&next);
    mix.run(4);
    let turn = 2.0 * (HZ / RATE * TAU).cos();
    for (what, listener) in [("channel", &mut channel), ("group", &mut group)] {
        let sound: Vec<f32> = heard(listener).into_iter().step_by(2).collect();
        assert_eq!(sound.len(), 9 * BLOCK, "{what}");
        let roughest = sound
            .windows(3)
            .map(|w| (w[0] - turn * w[1] + w[2]).abs())
            .fold(0.0, f32::max);
        assert!(roughest < 1e-3, "{what}: a step of {roughest}");
        let last = loudest(&sound[8 * BLOCK..]);
        assert!((last - 0.177).abs() < 0.002, "{what}: {last}");
    }
    assert_eq!(heard(&mut master).len(), 9 * 2 * BLOCK);

    // Gone from the setup: it ends once what it gave is read.
    next.channels.remove(0);
    mix.change(&next);
    mix.run(1);
    assert!(!channel.ended(), "its last block waits");
    let last = heard(&mut channel);
    assert_eq!(last.len(), 2 * BLOCK);
    assert!(last[last.len() - 1].abs() < 0.001, "it fades out");
    assert!(channel.ended() && !group.ended());
}

#[test]
fn an_input_that_joins_starts_softly_beside_those_that_go_on() {
    let mut inputs = Inputs::new(Layout::one_card(1));
    inputs.next(&[0.5; BLOCK], 0);
    inputs.change(&mut Frames::new(Layout::one_card(2)));
    let last = inputs.past().last().unwrap();
    assert_eq!(last[2 * BLOCK - 2..], [0.5, 0.0]);
    for joined in [[0.0, 0.25], [0.5, 0.5]] {
        let block = inputs.next(&[0.5; 2 * BLOCK], 0);
        assert_eq!([block[1], block[BLOCK + 1]], joined);
        assert!(block.iter().step_by(2).all(|x| *x == 0.5));
    }
}
