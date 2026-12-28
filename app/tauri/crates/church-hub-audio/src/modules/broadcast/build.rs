//! Builds a graph for a structural change on a thread of its own (effects allocate as they prepare) and hands it
//! to the mix thread, where it takes over within one block. The reply goes out once it plays.

use super::config::BroadcastConfig;
use super::graph::Graph;
use super::layout::Layout;
use super::model::Model;
use super::run::commands::Command;
use super::run::next::Next;
use crate::protocol::Failure;
use crate::respond::Responder;
use serde_json::json;
use std::sync::{Arc, Mutex};

pub fn spawn(
    model: Arc<Mutex<Model>>,
    next: BroadcastConfig,
    layout: Layout,
    rate: u32,
    max_block: usize,
    responder: Responder,
) {
    let generation = {
        let mut m = model.lock().expect("model lock");
        m.generation += 1;
        m.building = Some(layout.clone());
        m.generation
    };
    let shared = model.clone();
    let spawned = std::thread::Builder::new()
        .name("broadcast build".into())
        .spawn(move || {
            let built = Graph::build(&next, &layout, rate as f32, max_block);
            let mut m = model.lock().expect("model lock");
            let newest = m.generation == generation;
            if newest {
                m.building = None;
            }
            let mut graph = match built {
                Ok(graph) => Box::new(graph),
                Err(e) => return responder.reply(Err(Failure::bad_request(e))),
            };
            if !newest {
                return responder.reply(Err(Failure::failed("A newer setup took its place")));
            }
            m.config = next;
            m.layout = layout.clone();
            m.inserts = graph.inserts();
            m.latency
                .store(graph.latency(), std::sync::atomic::Ordering::Relaxed);
            m.resolve_profile(true);
            let channels = m.config.channels.len();
            m.opens.resize(channels, false);
            for c in 0..channels {
                let open = m.should_open(c);
                m.opens[c] = open;
                graph.jump_open(c, open);
            }
            // The monitor keeps what it soloed, where those strips still exist.
            m.solo.retain(|n| graph.has_node(*n));
            m.solo.iter().for_each(|n| graph.set_solo(*n, true));
            graph.set_solo_afl(m.solo_afl);
            let next = Next::new(graph, layout);
            let latency_ms = m.latency_frames() as f64 * 1000.0 / rate as f64;
            let _ = m.commands.send(Command::Swap(next));
            m.event("apply", "New setup".into());
            drop(m);
            responder.reply(Ok(json!({ "latencyMs": latency_ms, "rebuilt": true })));
        });
    if let Err(e) = spawned {
        log::error!("broadcast: no build thread: {e}");
        shared.lock().expect("model lock").building = None;
    }
}
