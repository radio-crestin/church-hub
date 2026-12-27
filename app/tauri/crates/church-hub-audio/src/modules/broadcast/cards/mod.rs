//! The extra cards a mix takes inputs from, beside the master card it runs on. Each opens on a thread of its own and
//! joins the mix when it gives sound; while it can't (unplugged, taken, hung) its channels are silent and it is tried
//! again every few seconds. None of them ever stops the mix or holds it up.

mod card;
mod check;
mod rows;
#[cfg(test)]
mod tests;

pub use check::{check, within};

use super::args::CardArgs;
use super::config::BroadcastConfig;
use super::layout::Layout;
use super::model::Model;
use super::run::commands::Command;
use super::run::mix_thread::BLOCK;
use crate::engine::Engine;
use crate::registry::Ctx;
use audio_io::{ClockedTap, NodeId, Pulse, StreamInfo, StreamOptions};
use card::Card;
use std::sync::mpsc::Sender;
use std::time::{Duration, Instant};

/// How long `start` and `apply` wait for the cards they open, so that what is wrong with one is said at once.
const OPEN_WAIT: Duration = Duration::from_millis(800);

pub struct Cards {
    /// The master card, and the rate the mix runs at.
    master: String,
    rate: u32,
    commands: Sender<Command>,
    /// The open cards and those being tried, in no order: `Layout` has the setup's.
    cards: Vec<Card>,
    next_key: u64,
    /// The node that tells the master's clock, only while there are extra cards.
    clock: Option<NodeId>,
}

impl Cards {
    pub fn new(master: String, rate: u32, commands: Sender<Command>) -> Self {
        Self {
            master,
            rate,
            commands,
            cards: Vec::new(),
            next_key: 1,
            clock: None,
        }
    }

    /// Takes on the setup's cards (checked by `check`): one that runs already goes on without a break. Returns their
    /// keys, as `Layout::new` takes them; the graph built on that layout is what they join, and `tidy` lets go of
    /// those no graph takes.
    pub fn take_on(&mut self, wanted: &[CardArgs], ctx: &mut Ctx) -> Vec<Option<u64>> {
        let keys = wanted
            .iter()
            .map(|w| Some(self.key(w.device_id.as_deref()?, w.sample_rate, ctx)))
            .collect();
        if !self.cards.is_empty() {
            self.read_clock(ctx);
        }
        let until = Instant::now() + OPEN_WAIT;
        self.poll(ctx);
        while self.cards.iter().any(Card::is_opening) && Instant::now() < until {
            std::thread::sleep(Duration::from_millis(5));
            self.poll(ctx);
        }
        keys
    }

    fn key(&mut self, device: &str, rate: Option<u32>, ctx: &mut Ctx) -> u64 {
        if let Some(card) = self.cards.iter_mut().find(|c| c.device == device) {
            card.set_rate(rate, ctx);
            return card.key;
        }
        let key = self.next_key;
        self.next_key += 1;
        self.cards.push(Card::new(key, device.into(), rate));
        key
    }

    /// Starts noting when the master's blocks come: the extra cards are read by it.
    fn read_clock(&mut self, ctx: &mut Ctx) {
        if self.clock.is_some() {
            return;
        }
        let (pulse, reader) = Pulse::new(self.rate);
        let options = StreamOptions {
            input: true,
            output: false,
            ..Default::default()
        };
        match ctx.engine.add_node(&self.master, &options, Box::new(pulse)) {
            Ok(node) => {
                self.clock = Some(node);
                let _ = self.commands.send(Command::Clock(Some(reader)));
            }
            Err(e) => log::error!("broadcast: no clock of {}: {e}", self.master),
        }
    }

    /// Opens what isn't open, as far as it goes without waiting, and gives up on cards that fell silent.
    pub fn poll(&mut self, ctx: &mut Ctx) {
        for card in &mut self.cards {
            let (master, rate) = (&self.master, self.rate);
            let make = |info: &StreamInfo| {
                let inputs = usize::from(info.input_channels);
                ClockedTap::new(inputs, info.sample_rate, rate, BLOCK)
            };
            if let Some(reader) = card.poll(ctx, master, make) {
                let _ = self
                    .commands
                    .send(Command::Card(card.key, Some(Box::new(reader))));
            }
        }
    }

    /// The first channel of the setup that asks a card that runs for an input it hasn't, in words.
    pub fn refuse(&self, config: &BroadcastConfig, layout: &Layout) -> Option<String> {
        self.cards
            .iter()
            .filter(|card| card.running().is_some())
            .find_map(|card| {
                let error = check::beyond(config, layout, card)?;
                Some(format!("{}: {error}", card.name))
            })
    }

    /// Lets go of the cards neither the graph that runs nor the one being built takes; whether there were any.
    pub fn tidy(&mut self, ctx: &mut Ctx, model: &Model) -> bool {
        let commands = &self.commands;
        let before = self.cards.len();
        self.cards.retain_mut(|card| {
            let taken = model.takes_card(card.key);
            if !taken {
                card.close(ctx);
                let _ = commands.send(Command::Card(card.key, None));
            }
            taken
        });
        if self.cards.is_empty() {
            self.stop_clock(ctx);
        }
        self.cards.len() != before
    }

    fn stop_clock(&mut self, ctx: &mut Ctx) {
        if let Some(node) = self.clock.take() {
            let _ = ctx.engine.remove_node(&self.master, node);
            let _ = self.commands.send(Command::Clock(None));
        }
    }

    /// The mix stops: every card with it.
    pub fn close(&mut self, ctx: &mut Ctx) {
        self.cards.iter_mut().for_each(|card| card.close(ctx));
        self.cards.clear();
        self.stop_clock(ctx);
    }

    pub fn stream_lost(&mut self, device: &str, reason: &str, engine: &Engine) {
        let runs = |card: &Card| card.running().is_some_and(|r| engine.runs(device, r.node));
        let mut its = self.cards.iter_mut().filter(|c| c.device == device);
        if let Some(card) = its.find(|card| !runs(card)) {
            card.lose(match reason {
                "gone" => "it was unplugged or switched off".into(),
                _ => "its format changed".into(),
            });
        }
    }

    /// Says what changed on the cards of the running graph since the last call, for people to read; whether anything
    /// did.
    pub fn say_news(&mut self, model: &Model) -> bool {
        let taken = |card: &&mut Card| model.layout.card(card.key).is_some();
        let news: Vec<String> = self
            .cards
            .iter_mut()
            .filter(taken)
            .filter_map(|card| card.news(&model.config, &model.layout))
            .collect();
        let any = !news.is_empty();
        news.into_iter().for_each(|m| model.event("card", m));
        any
    }

    fn get(&self, key: u64) -> Option<&Card> {
        self.cards.iter().find(|card| card.key == key)
    }
}
