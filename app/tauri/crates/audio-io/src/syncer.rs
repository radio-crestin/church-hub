//! Puts files on the disk (`sync_data`) from a thread of its own, through handles of their own, so the thread that
//! writes them never waits on a busy disk: a sync that takes seconds holds only the next one, never the writing.
//! Asked while one still runs, a sync is skipped: the next one covers what was written meanwhile.

use std::fs::File;
use std::sync::mpsc::{sync_channel, SyncSender};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;

pub struct Syncer {
    ask: Option<SyncSender<()>>,
    failed: Arc<Mutex<Option<String>>>,
    thread: Option<JoinHandle<()>>,
}

impl Syncer {
    /// Syncs `files` each time it is asked; `name` names its thread.
    pub fn new(name: String, files: Vec<File>) -> std::io::Result<Self> {
        let (ask, asked) = sync_channel::<()>(1);
        let failed = Arc::new(Mutex::new(None));
        let failure = failed.clone();
        let thread = std::thread::Builder::new().name(name).spawn(move || {
            while asked.recv().is_ok() {
                if let Err(e) = files.iter().try_for_each(File::sync_data) {
                    *failure.lock().unwrap() = Some(e.to_string());
                    return;
                }
            }
        })?;
        Ok(Self {
            ask: Some(ask),
            failed,
            thread: Some(thread),
        })
    }

    /// Asks for a sync of everything written so far, unless one is already waiting to run.
    pub fn sync(&self) {
        if let Some(ask) = &self.ask {
            // Full: one waits to run already. Disconnected: a sync failed, `failed` says why.
            let _ = ask.try_send(());
        }
    }

    /// Why a sync failed, once one has: the files may not be on the disk.
    pub fn failed(&self) -> Option<String> {
        self.failed.lock().unwrap().clone()
    }

    /// Waits for the sync in flight, then stops; why one failed, if one did.
    pub fn stop(mut self) -> Option<String> {
        self.ask.take();
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
        self.failed()
    }
}

impl Drop for Syncer {
    /// Never waits: a sync still running finishes on its own.
    fn drop(&mut self) {
        self.ask.take();
    }
}
