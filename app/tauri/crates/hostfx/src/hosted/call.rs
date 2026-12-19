//! A request to an installed plug-in's host, checked on the caller's thread (the engine's) and run where waiting for
//! the host is fine: here and now (`run`), or on the host's own request thread (`run_off`), so the audio daemon's
//! request loop never waits for a plug-in.

use super::Instance;
use serde::Serialize;
use serde_json::Value;
use std::sync::Arc;

type Run = Box<dyn FnOnce(&Instance) -> Result<Value, String> + Send>;

/// A request to an installed plug-in's host, checked and ready to run.
pub struct PluginCall {
    instance: Arc<Instance>,
    run: Run,
}

impl PluginCall {
    pub(crate) fn new<T: Serialize>(instance: Arc<Instance>, run: impl FnOnce(&Instance) -> Result<T, String> + Send + 'static) -> Self {
        Self { instance, run: Box::new(move |instance| run(instance).and_then(|v| serde_json::to_value(v).map_err(|e| e.to_string()))) }
    }

    /// Runs it here, waiting for the plug-in (each of its requests up to the host's request timeout).
    pub fn run(self) -> Result<Value, String> {
        (self.run)(&self.instance)
    }

    /// Runs it on the plug-in host's own request thread, after the calls before it, and hands the outcome to `done`
    /// there.
    pub fn run_off(self, done: impl FnOnce(Result<Value, String>) + Send + 'static) {
        let instance = self.instance.clone();
        instance.run_off(move || done(self.run()));
    }
}

impl std::fmt::Debug for PluginCall {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "PluginCall({})", self.instance.effect_id)
    }
}

