//! The callback path under an allocator that fails on any allocation: a duplex bridge and an input-only stream,
//! each running a graph with a tap, while nodes come and go.

use crate::driver::Driver;
use crate::duplex::Bridge;
use crate::graph::Graph;
use crate::stats::StreamStats;
use crate::tap::{Tap, TapSource};
use assert_no_alloc::assert_no_alloc;
use std::sync::Arc;

fn graph_driver(in_channels: usize, out_channels: usize) -> (Driver, crate::graph::GraphHandle) {
    let (mut graph, handle) = Graph::new();
    let driver = Driver::new(
        in_channels,
        out_channels,
        48_000,
        Box::new(move |block| graph.process(block)),
        Arc::new(StreamStats::default()),
    );
    (driver, handle)
}

#[test]
fn an_input_stream_with_a_tap_allocates_nothing() {
    let (mut driver, mut handle) = graph_driver(4, 0);
    let (tap, mut reader) = Tap::new(vec![1, 3], TapSource::Input, 4096);
    handle.add(Box::new(tap)).unwrap();
    let data: Vec<i16> = (0..4 * 256).map(|i| (i % 4) as i16 * 1000).collect();
    assert_no_alloc(|| {
        for _ in 0..8 {
            driver.run_input(&data, 4);
        }
    });
    let mut out = Vec::new();
    assert_eq!(reader.read_into(&mut out), 2048);
    assert!((out[0] - 1000.0 / 32768.0).abs() < 1e-6 && (out[1] - 3000.0 / 32768.0).abs() < 1e-6);
    assert_eq!(
        (reader.dropped_frames(), reader.start_position()),
        (0, Some(0))
    );
}

#[test]
fn a_duplex_bridge_allocates_nothing_while_nodes_come_and_go() {
    let (driver, mut handle) = graph_driver(2, 2);
    let (mut producer, consumer) = rtrb::RingBuffer::<f32>::new(8192 * 2 * 2);
    let mut bridge = Bridge::new(driver, consumer, 2, 2, 64, 1, 48_000);
    let mut output = vec![0.0f32; 64 * 2];
    let (tap, mut reader) = Tap::new(vec![0], TapSource::Input, 1 << 16);
    let tap_id = handle.add(Box::new(tap)).unwrap();
    for round in 0..100 {
        for _ in 0..64 * 2 {
            producer.push(0.5).unwrap();
        }
        if round == 50 {
            handle.remove(tap_id).unwrap();
        }
        assert_no_alloc(|| bridge.render(&mut output));
    }
    handle.collect();
    let mut out = Vec::new();
    // The cushion holds one block back; the tap ran for the blocks before its removal.
    assert!(reader.read_into(&mut out) >= 64 * 49);
    assert!(out.iter().skip(64).all(|s| *s == 0.5 || *s == 0.0));
}
