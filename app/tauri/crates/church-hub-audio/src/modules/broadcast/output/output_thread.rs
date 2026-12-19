//! The output thread: paced by the card (a tap of the backup inputs, read like the mix's), it takes each finished
//! mix block from a short queue, makes the backup leg, switches between them (tier 1) and hands the result to the
//! feeds. A mix block that isn't there in time is a miss: the backup goes on air, so the stream never stops.

use super::backup_leg::BackupLeg;
use super::feed::Feed;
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

/// Mix blocks the queue holds before the output takes from it, so a mix a little late is no miss.
pub const PRIME_BLOCKS: usize = 2;
/// More than this behind (the output fell behind the mix): the oldest go.
const MAX_QUEUED_BLOCKS: usize = 3;

pub struct OutputThread {
    pub reader: TapReader,
    pub width: usize,
    pub mix: rtrb::Consumer<f32>,
    pub leg: BackupLeg,
    pub switch: Switch,
    pub mix_feed: Option<Feed>,
    pub backup_feed: Option<Feed>,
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
    let (mut mix_block, mut out_block) = (vec![0.0f32; stereo], vec![0.0f32; stereo]);
    let (mut primed, mut ever_came) = (false, false);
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
        for b in 0..whole {
            let input = &pending[b * BLOCK * width..(b + 1) * BLOCK * width];
            let align = t.latency.load(Ordering::Relaxed) + PRIME_BLOCKS * BLOCK;
            let backup = t.leg.process(input, align);
            while t.mix.slots() > MAX_QUEUED_BLOCKS * stereo {
                t.mix
                    .read_chunk(stereo)
                    .expect("slots are there")
                    .commit_all();
            }
            if t.mix.slots() >= PRIME_BLOCKS * stereo {
                primed = true;
            }
            let came = primed && t.mix.slots() >= stereo;
            if came {
                let chunk = t.mix.read_chunk(stereo).expect("slots are there");
                let (a, rest) = chunk.as_slices();
                mix_block[..a.len()].copy_from_slice(a);
                mix_block[a.len()..].copy_from_slice(rest);
                chunk.commit_all();
            } else if primed {
                // A miss: the queue fills up again before the mix comes back on.
                primed = false;
                t.shared.missed_blocks.fetch_add(1, Ordering::Relaxed);
            }
            ever_came |= came;
            let change = if !ever_came {
                // Before the first mix block there is nothing to fail over from.
                out_block.fill(0.0);
                None
            } else {
                t.switch
                    .block(came.then_some(&mix_block[..]), backup, &mut out_block)
            };
            if let Some(change) = change {
                announce(&t.shared, &t.out, t.switch.leg, change);
            }
            if let Some(feed) = t.mix_feed.as_mut() {
                feed.push(&out_block);
            }
            if let Some(feed) = t.backup_feed.as_mut() {
                feed.push(backup);
            }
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
