//! The modules, each serving its own action namespace (`devices.*` here; `record.*`, `fx.*`, `listen.*`,
//! `monitor.*`, `measure.*` as their areas add them), and `process.*` for the process itself.

use crate::engine::Engine;
use crate::out::Out;
use crate::protocol::Failure;
use serde_json::{json, Value};

/// What an action gets besides its args: the shared streams and stdout for events.
pub struct Ctx<'a> {
    pub engine: &'a mut Engine,
    /// For a module's events (record's levels, fx's state); `devices` has none.
    pub out: &'a Out,
}

pub trait Module {
    /// The part of its actions' names before the dot.
    fn namespace(&self) -> &'static str;
    /// Runs one action (its name without the namespace). Long work goes to the module's own threads.
    fn handle(&mut self, action: &str, args: Value, ctx: &mut Ctx) -> Result<Value, Failure>;
    /// A device's stream died: stop what ran there (its nodes are gone with it).
    fn stream_lost(&mut self, _device: &str, _ctx: &mut Ctx) {}
    /// Twice a second: let go of what ended on its own (a file that failed to write, a playback that ran out).
    fn tick(&mut self, _ctx: &mut Ctx) {}
}

pub struct Registry {
    modules: Vec<Box<dyn Module>>,
}

impl Registry {
    pub fn new(modules: Vec<Box<dyn Module>>) -> Self {
        Self { modules }
    }

    pub fn handle(&mut self, action: &str, args: Value, ctx: &mut Ctx) -> Result<Value, Failure> {
        let (namespace, name) = action
            .split_once('.')
            .ok_or_else(|| Failure::unknown_action(action))?;
        if namespace == "process" {
            return self
                .process(name)
                .ok_or_else(|| Failure::unknown_action(action));
        }
        let module = self
            .modules
            .iter_mut()
            .find(|m| m.namespace() == namespace)
            .ok_or_else(|| Failure::unknown_action(action))?;
        module.handle(name, args, ctx)
    }

    pub fn stream_lost(&mut self, device: &str, ctx: &mut Ctx) {
        for module in self.modules.iter_mut() {
            module.stream_lost(device, ctx);
        }
    }

    pub fn tick(&mut self, ctx: &mut Ctx) {
        for module in self.modules.iter_mut() {
            module.tick(ctx);
        }
    }

    fn process(&self, name: &str) -> Option<Value> {
        match name {
            "hello" => Some(json!({
                "version": env!("CARGO_PKG_VERSION"),
                "pid": std::process::id(),
                "modules": self.modules.iter().map(|m| m.namespace()).collect::<Vec<_>>(),
            })),
            _ => None,
        }
    }
}
