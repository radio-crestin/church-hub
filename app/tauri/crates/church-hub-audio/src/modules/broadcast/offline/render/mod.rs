//! `broadcast.render`: the mix over a recording, offline and faster than real time, with a report: how loud each
//! part is, how clear the speech, the tone, what every insert did and what the detection heard. It tunes and checks
//! the mix any evening, without the console or a sound in the room. It needs no live mix, runs on a thread of its
//! own (one at a time), and reports by events: `broadcast.renderProgress`, then `broadcast.renderDone`.

mod analysis;
pub mod job;
mod measuring;
mod report;
mod run;
mod tracks;

use crate::out::Out;
use job::RenderJob;
use serde_json::json;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

/// Starts a render; `running` is true until it has reported.
pub fn spawn(
    job: RenderJob,
    dir: PathBuf,
    out_file: PathBuf,
    out: Out,
    running: Arc<AtomicBool>,
) -> Result<(), String> {
    job.validate()?;
    running.store(true, Ordering::Relaxed);
    let done = Done {
        running: running.clone(),
        out: out.clone(),
    };
    let spawned = std::thread::Builder::new()
        .name("broadcast render".into())
        .spawn(move || {
            let progress = |p: f64| {
                out.event(
                    "broadcast.renderProgress",
                    json!({ "progress": p.min(1.0) }),
                )
            };
            let report = run::render(&job, &dir, &out_file, progress);
            match report {
                Ok(report) => out.event("broadcast.renderDone", json!({ "report": report })),
                Err(e) => {
                    log::warn!("broadcast render: {e}");
                    out.event("broadcast.renderDone", json!({ "error": e }));
                }
            }
            drop(done);
        });
    if let Err(e) = spawned {
        running.store(false, Ordering::Relaxed);
        return Err(format!("No render thread: {e}"));
    }
    Ok(())
}

#[cfg(test)]
mod tests;

/// Ends the render however its thread ends: a panic still reports, and a new render may start.
struct Done {
    running: Arc<AtomicBool>,
    out: Out,
}

impl Drop for Done {
    fn drop(&mut self) {
        if std::thread::panicking() {
            log::error!("broadcast render: the render thread panicked");
            self.out.event(
                "broadcast.renderDone",
                json!({ "error": "The render failed" }),
            );
        }
        self.running.store(false, Ordering::Relaxed);
    }
}
