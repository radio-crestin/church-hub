//! The modules, each serving its own action namespace (`devices.*` and `acoustics.*` here; `record.*`, `fx.*`,
//! `listen.*`, `monitor.*`, `measure.*` as their areas add them), and `process.*` for the process itself.

use crate::engine::Engine;
use crate::out::Out;
use crate::protocol::Failure;
use crate::respond::{self, Deferred, Responder};
use serde_json::{json, Value};
use std::time::Duration;

/// What an action gets besides its args: the shared streams and stdout for events.
pub struct Ctx<'a> {
    pub engine: &'a mut Engine,
    /// For a module's events (record's levels, fx's state); `devices` has none.
    pub out: &'a Out,
    /// The request being handled; None in `stream_lost`.
    request: Option<Value>,
    deferred: Option<Deferred>,
}

impl<'a> Ctx<'a> {
    pub fn new(engine: &'a mut Engine, out: &'a Out) -> Self {
        Self {
            engine,
            out,
            request: None,
            deferred: None,
        }
    }

    pub fn for_request(engine: &'a mut Engine, out: &'a Out, id: Value) -> Self {
        Self {
            request: Some(id),
            ..Self::new(engine, out)
        }
    }

    /// Answers this request later instead of with what `handle` returns (an `Ok` is then ignored; an `Err` is still
    /// the answer). Hand the responder to the module's own thread; with no answer within `timeout` the caller gets
    /// a `timeout` error and `is_cancelled` turns true. Only while handling a request.
    pub fn defer(&mut self, timeout: Duration) -> Responder {
        let id = self
            .request
            .clone()
            .expect("defer is only for an action being handled");
        let (responder, deferred) = respond::defer(id, self.out.clone(), timeout);
        self.deferred = Some(deferred);
        responder
    }

    /// The deferral `defer` made, for the request loop.
    pub fn take_deferred(&mut self) -> Option<Deferred> {
        self.deferred.take()
    }
}

pub trait Module {
    /// The part of its actions' names before the dot.
    fn namespace(&self) -> &'static str;
    /// Runs one action (its name without the namespace). Long work goes to the module's own threads; an action
    /// that takes more than a few milliseconds answers through `ctx.defer`, so the requests after it don't wait.
    fn handle(&mut self, action: &str, args: Value, ctx: &mut Ctx) -> Result<Value, Failure>;
    /// A device's stream died (`reason`: gone, invalidated): stop what ran there (its nodes are gone with it).
    fn stream_lost(&mut self, _device: &str, _reason: &str, _ctx: &mut Ctx) {}
    /// Twice a second: let go of what ended on its own (a file that failed to write, a playback that ran out; fx
    /// frees what its audio thread gave back and retries a device).
    fn tick(&mut self, _ctx: &mut Ctx) {}
    /// Work the module keeps going with no stream open (a plug-in scan, a slot waiting for its device): the
    /// process is busy and stays.
    fn busy(&self) -> bool {
        false
    }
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

    pub fn stream_lost(&mut self, device: &str, reason: &str, ctx: &mut Ctx) {
        for module in self.modules.iter_mut() {
            module.stream_lost(device, reason, ctx);
        }
    }

    pub fn tick(&mut self, ctx: &mut Ctx) {
        for module in self.modules.iter_mut() {
            module.tick(ctx);
        }
    }

    pub fn busy(&self) -> bool {
        self.modules.iter().any(|m| m.busy())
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
