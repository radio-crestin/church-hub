//! Deferred replies: an action too slow for the request loop (fx.ping, measure.*, a plug-in scan) answers later
//! from its module's own thread, so the requests after it don't wait. `Ctx::defer` hands the module a `Responder`;
//! the loop keeps a `Deferred` for it and answers `timeout` when the deadline passes first. Each request gets one
//! reply: whichever of the responder, the timeout or the handler's own error comes first; the others are dropped.

use crate::out::Out;
use crate::protocol::{Failure, Reply};
use serde_json::Value;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

/// A module's way to answer a request later, from any thread. Dropped unanswered, it answers `failed`.
pub struct Responder {
    id: Value,
    out: Out,
    answered: Arc<AtomicBool>,
}

/// The loop's side of a deferred request: its deadline.
pub struct Deferred {
    id: Value,
    deadline: Instant,
    timeout: Duration,
    answered: Arc<AtomicBool>,
}

pub fn defer(id: Value, out: Out, timeout: Duration) -> (Responder, Deferred) {
    let answered = Arc::new(AtomicBool::new(false));
    (
        Responder {
            id: id.clone(),
            out: out.clone(),
            answered: answered.clone(),
        },
        Deferred {
            id,
            deadline: Instant::now() + timeout,
            timeout,
            answered,
        },
    )
}

impl Responder {
    pub fn reply(self, outcome: Result<Value, Failure>) {
        send(&self.id, &self.out, &self.answered, outcome);
    }

    /// The request was already answered (it timed out, or its handler failed): stop the work, nobody waits for it.
    #[allow(dead_code)] // for long work that can stop early (measure.*); fx.ping's analysis is too short to
    pub fn is_cancelled(&self) -> bool {
        self.answered.load(Ordering::SeqCst)
    }

    /// The flag `is_cancelled` reads, for work that checks it where the responder isn't at hand.
    pub fn cancel_flag(&self) -> Arc<AtomicBool> {
        self.answered.clone()
    }
}

impl Drop for Responder {
    fn drop(&mut self) {
        send(
            &self.id,
            &self.out,
            &self.answered,
            Err(Failure::failed("The action ended without an answer")),
        );
    }
}

impl Deferred {
    /// The handler failed after deferring: its error is the answer, and the responder's is dropped.
    pub fn fail(self, out: &Out, failure: Failure) {
        send(&self.id, out, &self.answered, Err(failure));
    }

    /// Answers `timeout` if the deadline passed unanswered; true while it still waits.
    pub fn waits(&self, out: &Out, now: Instant) -> bool {
        if self.answered.load(Ordering::SeqCst) {
            return false;
        }
        if now < self.deadline {
            return true;
        }
        let ms = self.timeout.as_millis();
        crate::log!(Warning, "request {} unanswered after {ms} ms", self.id);
        send(
            &self.id,
            out,
            &self.answered,
            Err(Failure::timeout(format!("No answer within {ms} ms"))),
        );
        false
    }
}

/// Writes the request's one reply, unless it was already answered.
fn send(id: &Value, out: &Out, answered: &AtomicBool, outcome: Result<Value, Failure>) {
    if !answered.swap(true, Ordering::SeqCst) {
        out.line(&Reply::of(id.clone(), outcome));
    }
}
