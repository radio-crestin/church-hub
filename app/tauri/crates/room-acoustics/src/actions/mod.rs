//! The crate's actions, one per file, for a host to serve by name (`handle`): each takes the request's JSON and
//! returns the response's JSON. Errors from the request are `UserError`s (their message is for the user); any
//! other error is a bug, logged.
//!
//! Some take seconds (a non-rectangular room's modes, a long analysis): a host runs them off its I/O thread.

mod analyze;
mod analyze_audio;
mod design_peq;
mod eq_response;
mod predict;
mod room_view;

pub use analyze::analyze;
pub use analyze_audio::analyze_audio;
pub use design_peq::{design_peq, DesignPeqRequest};
pub use eq_response::{eq_response, EqResponseRequest};
pub use predict::predict;
pub use room_view::room_view;

use crate::util::{log_error, user_error, with_cancel, Result};
use std::sync::atomic::AtomicBool;
use std::sync::Arc;
use serde_json::Value;

/// Every action `handle` serves.
pub const ACTIONS: [&str; 6] = ["predict", "roomView", "analyze", "analyzeAudio", "designPeq", "eqResponse"];

/// Runs one action by name. A panic in the maths (a bug the request found) comes back as an error and is logged,
/// so the host process (the one holding the sound cards) keeps running.
pub fn handle(action: &str, request: &Value) -> Result<Value> {
    handle_cancellable(action, request, Arc::new(AtomicBool::new(false)))
}

/// `handle`, stopping with an error soon after `cancel` turns true (the host gave up waiting: a timeout).
pub fn handle_cancellable(action: &str, request: &Value, cancel: Arc<AtomicBool>) -> Result<Value> {
    with_cancel(cancel, || run(action, request))
}

fn run(action: &str, request: &Value) -> Result<Value> {
    let run = || match action {
        "predict" => predict(request),
        "roomView" => room_view(request),
        "analyze" => analyze(request),
        "analyzeAudio" => analyze_audio(request),
        "designPeq" => design_peq(request),
        "eqResponse" => eq_response(request),
        _ => user_error(format!("No action {action}: one of {}", ACTIONS.join(", "))),
    };
    match std::panic::catch_unwind(run) {
        Ok(result) => result,
        Err(panic) => {
            let message = panic.downcast_ref::<String>().cloned().or_else(|| panic.downcast_ref::<&str>().map(|s| s.to_string()));
            let message = message.unwrap_or_else(|| "unknown panic".into());
            log_error(format!("{action} failed: {message}"));
            Err(format!("{action} failed: {message}").into())
        }
    }
}

/// The request as an object (`{}` for null), or a UserError naming the action.
fn object<'a>(request: &'a Value, action: &str) -> Result<&'a Value> {
    match request {
        Value::Object(_) => Ok(request),
        _ => user_error(format!("{action} takes a JSON object")),
    }
}
