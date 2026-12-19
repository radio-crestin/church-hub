//! `acoustics.*`: the room acoustics maths (the room-acoustics crate), JSON in and JSON out, answered from a pool of
//! WORKERS threads (a non-rectangular room's modes or a long analysis take seconds, and the eigen-solve already uses
//! every core), so the requests after it don't wait and a burst of them queues instead of piling up threads.
//! - `acoustics.predict`, `acoustics.roomView`, `acoustics.analyze`, `acoustics.analyzeAudio`,
//!   `acoustics.designPeq`, `acoustics.eqResponse`: room-acoustics' actions, their args its request.
//! - `acoustics.analyzeMix {tracks: [{path, name?}], startS?, durationS?, pairs?, masking?}`: room-acoustics' mix
//!   analysis (per channel and between channels, `room_acoustics::mix`) on WAV files read here (`mix_files`), a
//!   recording still being written included.
//! - `acoustics.render {path, startS, durationS, out, format: pcm16|float32, ops}` → `{out, frames, sampleRate}`: a
//!   window of a WAV as one channel through gain, filter, EQ, compressor and gate ops, written as a mono WAV
//!   (`mix_render`): the simulated after of a mix change, or with no ops a clip.
//! - `timeoutMs` (default 120000) among the args bounds the wait, queued time included; after it the work stops
//!   (a queued job never starts, a running one stops at its next check) and is not answered.
//!
//! A bad request comes back as `bad_request` with a message for the user; anything else is `failed`.

use crate::protocol::Failure;
use crate::registry::{Ctx, Module};
use crate::respond::Responder;
use room_acoustics::UserError;
use serde_json::Value;
use std::error::Error;
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

pub struct Acoustics;

const DEFAULT_TIMEOUT_MS: u64 = 120_000;
/// The actions whose files are read here, not by room-acoustics.
const ANALYZE_MIX: &str = "analyzeMix";
const RENDER: &str = "render";
/// Acoustics jobs running at once.
const WORKERS: usize = 2;

struct Job {
    action: String,
    args: Value,
    responder: Responder,
}

impl Module for Acoustics {
    fn namespace(&self) -> &'static str {
        "acoustics"
    }

    fn handle(&mut self, action: &str, mut args: Value, ctx: &mut Ctx) -> Result<Value, Failure> {
        if !room_acoustics::ACTIONS.contains(&action) && action != ANALYZE_MIX && action != RENDER {
            return Err(Failure::unknown_action(&format!("acoustics.{action}")));
        }
        let timeout = args
            .as_object_mut()
            .and_then(|fields| fields.remove("timeoutMs"))
            .and_then(|ms| ms.as_u64())
            .unwrap_or(DEFAULT_TIMEOUT_MS);
        let jobs = queue()?;
        let responder = ctx.defer(Duration::from_millis(timeout));
        let job = Job {
            action: action.to_string(),
            args,
            responder,
        };
        // the workers live as long as the process; a send fails only if every one of them died
        if let Err(lost) = jobs.send(job) {
            lost.0
                .responder
                .reply(Err(Failure::failed("No acoustics worker is running")));
        }
        Ok(Value::Null)
    }
}

/// The queue the workers take jobs from, started with the first request.
fn queue() -> Result<&'static Sender<Job>, Failure> {
    static QUEUE: OnceLock<Sender<Job>> = OnceLock::new();
    if let Some(jobs) = QUEUE.get() {
        return Ok(jobs);
    }
    let (jobs, taken) = channel::<Job>();
    let taken = Arc::new(Mutex::new(taken));
    for n in 0..WORKERS {
        let taken = taken.clone();
        std::thread::Builder::new()
            .name(format!("acoustics-{n}"))
            .spawn(move || work(&taken))
            .map_err(|error| {
                Failure::failed(format!("No thread for the acoustics maths: {error}"))
            })?;
    }
    Ok(QUEUE.get_or_init(|| jobs))
}

fn work(taken: &Mutex<Receiver<Job>>) {
    loop {
        let next = match taken.lock() {
            Ok(receiver) => receiver.recv(),
            Err(_) => return,
        };
        let Ok(Job {
            action,
            args,
            responder,
        }) = next
        else {
            return;
        };
        if responder.is_cancelled() {
            continue; // timed out while queued
        }
        let cancel = responder.cancel_flag();
        let outcome = if action == ANALYZE_MIX {
            room_acoustics::util::with_cancel(cancel, || super::mix_files::analyze(&args))
        } else if action == RENDER {
            room_acoustics::util::with_cancel(cancel, || super::mix_render::render(&args))
        } else {
            room_acoustics::handle_cancellable(&action, &args, cancel)
        }
        .map_err(failure_of);
        if !responder.is_cancelled() {
            responder.reply(outcome);
        }
    }
}

fn failure_of(error: Box<dyn Error + Send + Sync>) -> Failure {
    if error.is::<UserError>() {
        Failure::bad_request(error.to_string())
    } else {
        Failure::failed(error.to_string())
    }
}
