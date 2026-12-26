use super::super::config::{BroadcastConfig, ChannelConfig, InsertConfig, StripParams};
use super::super::layout::Layout;
use super::super::node::{Node, ProbePoint, Stage};
use super::probe::Probe;
use super::Graph;

const SR: f32 = 48_000.0;
const BLOCK: usize = 480;

fn config(channels: usize) -> BroadcastConfig {
    BroadcastConfig {
        channels: (0..channels)
            .map(|i| ChannelConfig {
                name: format!("Ch {}", i + 1),
                source: i as u16 + 1,
                ..Default::default()
            })
            .collect(),
        ..Default::default()
    }
}

/// Runs `blocks` of a steady 0.25 on every input and returns the last block's output peak per side.
fn run(graph: &mut Graph, inputs: usize, blocks: usize) -> (f32, f32) {
    let input = vec![0.25f32; BLOCK * inputs];
    let mut peaks = (0.0, 0.0);
    for _ in 0..blocks {
        let out = graph.process(&input, inputs, BLOCK);
        peaks = out.chunks(2).fold((0.0f32, 0.0f32), |(l, r), f| {
            (l.max(f[0].abs()), r.max(f[1].abs()))
        });
    }
    peaks
}

#[test]
fn a_centred_open_channel_reaches_both_sides_at_minus_3_db_and_a_closed_one_not_at_all() {
    let mut graph = Graph::build(&config(1), &Layout::one_card(2), SR, BLOCK).unwrap();
    assert_eq!(
        run(&mut graph, 1, 20),
        (0.0, 0.0),
        "a channel starts closed"
    );
    graph.set_open(0, true);
    let (l, r) = run(&mut graph, 1, 40);
    let expected = 0.25 * std::f32::consts::FRAC_1_SQRT_2;
    assert!(
        (l - expected).abs() < 0.01 && (r - expected).abs() < 0.01,
        "{l} {r}"
    );
}

#[test]
fn a_fader_at_minus_90_takes_a_channel_out() {
    let mut cfg = config(2);
    cfg.channels[1].strip = StripParams {
        fader_db: -90.0,
        ..Default::default()
    };
    let mut graph = Graph::build(&cfg, &Layout::one_card(2), SR, BLOCK).unwrap();
    graph.set_open(1, true);
    assert_eq!(run(&mut graph, 2, 20), (0.0, 0.0));
    graph.set_open(0, true);
    assert!(run(&mut graph, 2, 20).0 > 0.1);
}

#[test]
fn a_lookahead_insert_on_one_channel_delays_the_others_to_match() {
    let mut cfg = config(2);
    cfg.channels[0].inserts.push(InsertConfig {
        id: "lim".into(),
        effect: "ss-limiter".into(),
        ..Default::default()
    });
    cfg.channels[0].strip.pan = -1.0;
    cfg.channels[1].strip.pan = 1.0;
    let mut graph = Graph::build(&cfg, &Layout::one_card(2), SR, BLOCK).unwrap();
    assert!(graph.channel_latency > 0);
    assert!(graph.latency() >= graph.channel_latency);
    graph.jump_open(0, true);
    graph.jump_open(1, true);
    // A small click on both inputs at once comes out on both sides at the same sample.
    let mut input = vec![0.0f32; BLOCK * 2];
    input[100 * 2] = 0.1;
    input[100 * 2 + 1] = 0.1;
    let silence = vec![0.0f32; BLOCK * 2];
    let mut at = [None, None];
    for b in 0..20 {
        let out = graph
            .process(if b == 0 { &input } else { &silence }, 2, BLOCK)
            .to_vec();
        for (f, frame) in out.chunks(2).enumerate() {
            for side in 0..2 {
                if at[side].is_none() && frame[side].abs() > 0.05 {
                    at[side] = Some(b * BLOCK + f);
                }
            }
        }
    }
    assert!(
        at[0].is_some() && at[0] == at[1],
        "left {:?}, right {:?}",
        at[0],
        at[1]
    );
    assert_eq!(
        at[0],
        Some(100 + graph.latency()),
        "the reported latency is the real one"
    );
}

#[test]
fn the_master_always_ends_with_the_safety_limiter() {
    let graph = Graph::build(&config(1), &Layout::one_card(2), SR, BLOCK).unwrap();
    let inserts = graph.inserts();
    let last = inserts.last().unwrap();
    assert_eq!(
        (last.node, last.id.as_str(), last.effect.as_str()),
        (Node::Master, "safety", "ss-limiter")
    );
}

#[test]
fn a_probe_hears_its_point_and_moves_to_a_new_graph() {
    let mut graph = Graph::build(&config(1), &Layout::one_card(2), SR, BLOCK).unwrap();
    graph.set_open(0, true);
    let point = ProbePoint {
        node: Node::Channel { index: 0 },
        stage: Stage::Input,
    };
    let (probe, mut reader) = Probe::new(1, point, 48_000, 1.0);
    graph.add_probe(probe).map_err(|_| ()).unwrap();
    run(&mut graph, 1, 2);
    let mut heard = Vec::new();
    reader.drain(&mut heard);
    assert_eq!(heard.len(), 2 * BLOCK);
    let mut next = Graph::build(&config(1), &Layout::one_card(2), SR, BLOCK).unwrap();
    graph.move_probes_to(&mut next);
    run(&mut next, 1, 1);
    heard.clear();
    reader.drain(&mut heard);
    assert_eq!(heard.len(), BLOCK);
}

#[test]
fn a_bad_setup_is_refused_with_why() {
    let mut cfg = config(2);
    cfg.channels[1].name = "Ch 1".into();
    assert!(Graph::build(&cfg, &Layout::one_card(2), SR, BLOCK)
        .err()
        .unwrap()
        .contains("Two channels"));
    let mut cfg = config(1);
    cfg.channels[0].inserts.push(InsertConfig {
        id: "x".into(),
        effect: "no-such".into(),
        ..Default::default()
    });
    assert!(Graph::build(&cfg, &Layout::one_card(2), SR, BLOCK).is_err());
}

#[test]
fn the_graph_never_allocates_per_block() {
    let mut cfg = config(3);
    cfg.channels[0].inserts.push(InsertConfig {
        id: "eq".into(),
        effect: "ss-eq".into(),
        ..Default::default()
    });
    cfg.channels[1].inserts.push(InsertConfig {
        id: "dyn".into(),
        effect: "ss-dynamics".into(),
        ..Default::default()
    });
    let mut graph = Graph::build(&cfg, &Layout::one_card(2), SR, BLOCK).unwrap();
    for c in 0..3 {
        graph.set_open(c, true);
    }
    let input = vec![0.1f32; BLOCK * 3];
    graph.process(&input, 3, BLOCK);
    assert_no_alloc::assert_no_alloc(|| {
        for _ in 0..10 {
            graph.process(&input, 3, BLOCK);
        }
    });
}
