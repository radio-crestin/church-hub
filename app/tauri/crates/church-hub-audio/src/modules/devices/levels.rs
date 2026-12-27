//! `devices.watchLevels`: what each input of some cards hears, for whoever chooses among them. Every card is opened
//! for listening only, as a guest (`Engine::add_guest`): one that runs already is joined, and one only watched is given
//! up to whoever needs it, then joined there. Each opens on a thread of its own, so one that hangs or fails is only
//! that one's trouble; it is tried again every few seconds.

use super::peaks::{Peaks, PeaksNode};
use crate::out::Out;
use crate::registry::Ctx;
use audio_io::{is_asio, NodeId, StreamOptions};
use serde_json::json;
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

const EVERY: Duration = Duration::from_millis(100);
/// Between two tries at a card that failed, and how long one may take to open before that is said.
const RETRY: Duration = Duration::from_secs(3);
/// Nobody hears these streams: long periods, so they cost next to nothing.
const BUFFER_FRAMES: u32 = 1_024;

/// What the events say of the watched cards.
#[derive(Default)]
struct Heard {
    levels: BTreeMap<String, Peaks>,
    failed: BTreeMap<String, String>,
}

struct Card {
    device: String,
    /// Its node, while it is heard.
    node: Option<NodeId>,
    /// When it is tried next.
    next: Instant,
    asked: Instant,
}

/// The cards watched; none of them left, the events end.
#[derive(Default)]
pub struct Levels {
    cards: Vec<Card>,
    heard: Arc<Mutex<Heard>>,
    stop: Option<Arc<AtomicBool>>,
}

impl Levels {
    /// Watches these cards and no others.
    pub fn watch(&mut self, devices: Vec<String>, ctx: &mut Ctx) -> Result<(), String> {
        let (keep, go): (Vec<Card>, Vec<Card>) = std::mem::take(&mut self.cards)
            .into_iter()
            .partition(|card| devices.contains(&card.device));
        self.cards = keep;
        for card in go {
            self.let_go(&card, ctx);
        }
        for device in devices {
            if !self.cards.iter().any(|card| card.device == device) {
                self.cards.push(Card {
                    device,
                    node: None,
                    next: Instant::now(),
                    asked: Instant::now(),
                });
            }
        }
        self.poll(ctx);
        self.tell(ctx.out)
    }

    fn let_go(&self, card: &Card, ctx: &mut Ctx) {
        match card
            .node
            .filter(|node| ctx.engine.runs(&card.device, *node))
        {
            Some(node) => {
                let _ = ctx.engine.remove_node(&card.device, node);
            }
            None => ctx.engine.forget_opening(&card.device, true),
        }
        let mut heard = self.heard.lock().expect("levels lock");
        heard.levels.remove(&card.device);
        heard.failed.remove(&card.device);
    }

    /// Listens to the cards that aren't heard (any more), as far as it goes without waiting.
    pub fn poll(&mut self, ctx: &mut Ctx) {
        let now = Instant::now();
        for card in &mut self.cards {
            let device = &card.device;
            if card.node.is_some_and(|node| ctx.engine.runs(device, node)) || now < card.next {
                continue;
            }
            if card.node.take().is_some() {
                card.asked = now;
                let mut heard = self.heard.lock().expect("levels lock");
                heard.levels.remove(device);
            }
            let options = StreamOptions {
                buffer_frames: BUFFER_FRAMES,
                input: true,
                output: false,
                ..Default::default()
            };
            // Its driver would be loaded, which can take the card from another program: only one that runs is heard.
            if is_asio(device) && ctx.engine.stream(device, &options).is_none() {
                self.heard
                    .lock()
                    .expect("levels lock")
                    .failed
                    .insert(device.clone(), "asio".into());
                continue;
            }
            let mut peaks = None;
            let polled = ctx.engine.poll_node(device, &options, true, |info| {
                let (node, heard) = PeaksNode::new(usize::from(info.input_channels));
                peaks = Some(heard);
                Box::new(node)
            });
            let mut heard = self.heard.lock().expect("levels lock");
            match (polled, peaks) {
                (Some(Ok(node)), Some(peaks)) => {
                    card.node = Some(node);
                    heard.failed.remove(device);
                    heard.levels.insert(device.clone(), peaks);
                }
                (Some(Err(e)), _) => {
                    card.next = now + RETRY;
                    card.asked = card.next;
                    heard.failed.insert(device.clone(), e);
                }
                _ if now > card.asked + RETRY => {
                    let slow = "It is taking long to open: it may have hung".into();
                    heard.failed.insert(device.clone(), slow);
                }
                _ => {}
            }
        }
    }

    /// Starts the events with the first card, and ends them with the last.
    fn tell(&mut self, out: &Out) -> Result<(), String> {
        if self.cards.is_empty() {
            if let Some(stop) = self.stop.take() {
                stop.store(true, Ordering::Relaxed);
            }
            return Ok(());
        }
        if self.stop.is_some() {
            return Ok(());
        }
        let stop = Arc::new(AtomicBool::new(false));
        let (stopping, heard, out) = (stop.clone(), self.heard.clone(), out.clone());
        std::thread::Builder::new()
            .name("device levels".into())
            .spawn(move || {
                while !stopping.load(Ordering::Relaxed) {
                    let event = {
                        let heard = heard.lock().expect("levels lock");
                        let levels: BTreeMap<&String, Vec<f32>> = heard
                            .levels
                            .iter()
                            .map(|(id, peaks)| (id, peaks.take_db()))
                            .collect();
                        json!({ "levels": levels, "failed": heard.failed })
                    };
                    out.event("devices.levels", event);
                    std::thread::sleep(EVERY);
                }
            })
            .map_err(|e| e.to_string())?;
        self.stop = Some(stop);
        Ok(())
    }

    /// Something is watched, though maybe no card opened yet.
    pub fn any(&self) -> bool {
        !self.cards.is_empty()
    }
}
