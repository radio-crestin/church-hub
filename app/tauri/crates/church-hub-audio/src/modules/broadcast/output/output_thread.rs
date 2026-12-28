//! The output thread: paced by the card (a tap of the backup inputs, read like the mix's), it takes each finished
//! mix block when it is its turn (`mix_queue`), makes the backup leg, switches between them and hands the result to the feed. A mix block that isn't there in time is a miss: the backup, where there is one, goes on air, so the stream never stops.

use super::backup_leg::BackupLeg;
use super::feed::Feed;
use super::mix_queue::MixQueue;
use super::switch::{Change, Leg, Switch};
use super::OutputShared;
use crate::modules::broadcast::model::now_ms;
use crate::modules::broadcast::run::mix_thread::BLOCK;
use crate::out::Out;
use audio_io::TapReader;
use serde_json::json;
use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::Duration;

pub struct OutputThread {
    pub reader: TapReader,
    pub width: usize,
    pub mix: MixQueue,
    pub leg: BackupLeg,
    pub switch: Switch,
    pub feed: Feed,
    pub shared: Arc<OutputShared>,
    pub latency: Arc<std::sync::atomic::AtomicUsize>,
    pub out: Out,
}

pub fn spawn(thread: OutputThread) -> Result<(), String> {
    std::thread::Builder::new()
        .name("broadcast output".into())
        .spawn(move || run(thread))
        .map(|_| ())
        .map_err(|e| e.to_string())
}

fn run(mut t: OutputThread) {
    let width = t.width.max(1);
    let stereo = 2 * BLOCK;
    let mut pending: Vec<f32> = Vec::with_capacity(BLOCK * width * 8);
    let mut out_block = vec![0.0f32; stereo];
    let mut ever_came = false;
    let mut hand = t.shared.hand.load(Ordering::Relaxed);
    while !t.shared.stop.load(Ordering::Relaxed) {
        let wanted = t.shared.hand.load(Ordering::Relaxed);
        if wanted != hand {
            hand = wanted;
            if let Some(change) = t.switch.set_hand(hand) {
                announce(&t.shared, &t.out, t.switch.leg, change);
            }
        }
        t.reader.read_into(&mut pending);
        if pending.len() < BLOCK * width {
            std::thread::sleep(Duration::from_millis(1));
            continue;
        }
        let whole = pending.len() / (BLOCK * width);
        let read = t.reader.position().unwrap_or_default();
        let first = read - (pending.len() / width) as u64;
        for b in 0..whole {
            let input = &pending[b * BLOCK * width..(b + 1) * BLOCK * width];
            let mix_block = t.mix.take(first + (b * BLOCK) as u64);
            let behind = t.mix.behind();
            t.shared.mix_behind.store(behind, Ordering::Relaxed);
            let align = t.latency.load(Ordering::Relaxed) + behind as usize;
            let backup = t.leg.process(input, align);
            let came = mix_block.is_some();
            if ever_came && !came {
                t.shared.missed_blocks.fetch_add(1, Ordering::Relaxed);
            }
            ever_came |= came;
            let change = if !ever_came {
                // Before the first mix block there is nothing to fail over from.
                out_block.fill(0.0);
                None
            } else {
                let mix = mix_block.as_ref().map(|block| &block.sound[..]);
                t.switch.block(mix, backup, &mut out_block)
            };
            if let Some(change) = change {
                announce(&t.shared, &t.out, t.switch.leg, change);
            }
            t.feed.push(&out_block);
        }
        pending.drain(..whole * BLOCK * width);
    }
}

fn announce(shared: &OutputShared, out: &Out, leg: Leg, change: Change) {
    shared.leg.store(leg == Leg::Backup, Ordering::Relaxed);
    shared.since_ms.store(now_ms(), Ordering::Relaxed);
    let message = match change {
        Change::FailedOver => {
            shared.failovers.fetch_add(1, Ordering::Relaxed);
            "The mix was late: the backup is on air".to_string()
        }
        Change::Returned => "The mix is steady again: back on air".to_string(),
        Change::ByHand(leg) => format!("On air by hand: {}", leg.word()),
    };
    out.event("broadcast.state", json!({ "leg": leg.word() }));
    out.event(
        "broadcast.event",
        json!({ "at": now_ms(), "kind": "on-air", "message": message }),
    );
}
