//! `acoustics.*`: the room acoustics maths (the room-acoustics crate), JSON in and JSON out, each answered from its
//! own thread (a non-rectangular room's modes or a long analysis take seconds), so the requests after it don't wait.
//! - `acoustics.predict`, `acoustics.roomView`, `acoustics.analyze`, `acoustics.analyzeAudio`,
//!   `acoustics.designPeq`, `acoustics.eqResponse`: room-acoustics' actions, their args its request.
//! - `timeoutMs` (default 120000) among the args bounds the wait; the work stops being answered after it.
//!
//! A bad request comes back as `bad_request` with a message for the user; anything else is `failed`.

use crate::protocol::Failure;
use crate::registry::{Ctx, Module};
use room_acoustics::UserError;
use serde_json::Value;
use std::error::Error;
use std::time::Duration;

pub struct Acoustics;

const DEFAULT_TIMEOUT_MS: u64 = 120_000;

impl Module for Acoustics {
    fn namespace(&self) -> &'static str {
        "acoustics"
    }

    fn handle(&mut self, action: &str, mut args: Value, ctx: &mut Ctx) -> Result<Value, Failure> {
        if !room_acoustics::ACTIONS.contains(&action) {
            return Err(Failure::unknown_action(&format!("acoustics.{action}")));
        }
        let timeout = args
            .as_object_mut()
            .and_then(|fields| fields.remove("timeoutMs"))
            .and_then(|ms| ms.as_u64())
            .unwrap_or(DEFAULT_TIMEOUT_MS);
        let responder = ctx.defer(Duration::from_millis(timeout));
        let name = action.to_string();
        std::thread::Builder::new()
            .name(format!("acoustics.{action}"))
            .spawn(move || {
                let outcome = room_acoustics::handle(&name, &args).map_err(failure_of);
                if !responder.is_cancelled() {
                    responder.reply(outcome);
                }
            })
            .map_err(|error| Failure::failed(format!("No thread for acoustics.{action}: {error}")))?;
        Ok(Value::Null)
    }
}

fn failure_of(error: Box<dyn Error + Send + Sync>) -> Failure {
    if error.is::<UserError>() {
        Failure::bad_request(error.to_string())
    } else {
        Failure::failed(error.to_string())
    }
}
