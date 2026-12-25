//! The check that Church Hub and the computer follow each other's volume, and
//! what keeps it safe on somebody's computer: only the output it began on is
//! changed, a muted one stays muted, one that isn't never gets louder, and the
//! volume is put back however the check ends.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, RecvTimeoutError};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

use system_volume::{OpenOutput, Output, SystemVolume};

const SHORT: Duration = Duration::from_millis(700);
const LONG: Duration = Duration::from_secs(3);
/// A sound card may take a moment to show a change.
const SETTLES: Duration = Duration::from_millis(200);

/// Finding the output, and putting its volume back, may each take this long.
const LOOK_LIMIT: Duration = Duration::from_secs(4);
/// The check itself: with the looks around it, 16 seconds at most.
pub const CHECK_LIMIT: Duration = Duration::from_secs(8);

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Sound {
    /// 0 to 1, as the computer has it, not rounded.
    pub volume: f32,
    pub muted: bool,
}

/// The output the check runs on, reached without Church Hub's code. It can be
/// muted, never unmuted.
pub trait Speaker: Send + Sync {
    fn id(&self) -> String;
    fn name(&self) -> String;
    fn sound(&self) -> Result<Sound, String>;
    fn set_volume(&self, volume: f32) -> Result<(), String>;
    fn mute(&self) -> Result<(), String>;
}

/// Every change of the volume during the check goes through it.
#[derive(Clone)]
pub struct Guard {
    speaker: Arc<dyn Speaker>,
    before: Sound,
    over: Arc<AtomicBool>,
}

impl Guard {
    /// Makes one change, and looks at the mute right after it.
    fn change(&self, set: impl FnOnce() -> Result<(), String>) -> Result<(), String> {
        if self.over.load(Ordering::SeqCst) {
            return Err("the check is over".into());
        }
        let was_set = set();
        self.keep_muted()?;
        was_set
    }

    /// Ends the check when an output that was muted no longer is: it is muted
    /// again at once, and its volume put back.
    fn keep_muted(&self) -> Result<(), String> {
        let now = self.speaker.sound();
        if !self.before.muted || matches!(now, Ok(Sound { muted: true, .. })) {
            return Ok(());
        }
        self.over.store(true, Ordering::SeqCst);
        let muted = self.speaker.mute();
        let quiet = self.speaker.set_volume(self.before.volume);
        Err(format!(
            "STOPPED: it was no longer muted ({now:?}); muted again: {muted:?}, volume back: {quiet:?}"
        ))
    }

    fn say(&self, when: &str) -> Result<Sound, String> {
        let sound = self.speaker.sound()?;
        println!("{when}: {} {}", self.speaker.name(), told(sound));
        Ok(sound)
    }

    /// Church Hub's own way to the output, held to the one the check began on.
    pub fn around(&self, open: OpenOutput) -> OpenOutput {
        let guard = self.clone();
        Box::new(move || {
            let output = open()?;
            if output.id()? != guard.speaker.id() {
                return Err("STOPPED: the default output is another one now".into());
            }
            Ok(Box::new(Guarded {
                output,
                guard: guard.clone(),
            }))
        })
    }

    /// The volume as it was, exactly, and muted if it was: set until it reads
    /// so twice, `SETTLES` apart.
    fn put_back(&self) -> Result<(), String> {
        self.over.store(true, Ordering::SeqCst);
        let mut in_a_row = 0;
        let mut why = String::new();
        for _ in 0..12 {
            match self.put_back_once() {
                Ok(()) => in_a_row += 1,
                Err(e) => (in_a_row, why) = (0, e),
            }
            if in_a_row == 2 {
                return self.say("AFTER").map(|_| ());
            }
            thread::sleep(SETTLES);
        }
        Err(why)
    }

    fn put_back_once(&self) -> Result<(), String> {
        let now = self.speaker.sound();
        let is_back = |now: &Sound| {
            (now.volume - self.before.volume).abs() < 0.0005 && now.muted == self.before.muted
        };
        if matches!(&now, Ok(now) if is_back(now)) {
            return Ok(());
        }
        let muted = match now {
            Ok(Sound { muted: true, .. }) => Ok(()),
            _ if self.before.muted => self.speaker.mute(),
            _ => Ok(()),
        };
        // Also when it can't be muted: at its own volume it is as quiet as it was.
        self.speaker.set_volume(self.before.volume)?;
        muted?;
        Err("it is not as it was".into())
    }
}

struct Guarded {
    output: Box<dyn Output>,
    guard: Guard,
}

impl Output for Guarded {
    fn id(&self) -> Result<String, String> {
        self.output.id()
    }

    fn volume(&self) -> Result<f32, String> {
        self.guard.keep_muted()?;
        self.output.volume()
    }

    fn set_volume(&self, volume: f32) -> Result<(), String> {
        self.guard.change(|| self.output.set_volume(volume))
    }
}

fn told(sound: Sound) -> String {
    let muted = if sound.muted { "muted" } else { "NOT muted" };
    format!("at {:.2}%, {muted}", sound.volume * 100.0)
}

/// Runs `work` on a thread of its own; an error when it fails, panics or takes
/// longer than `limit`.
fn within<T: Send + 'static>(
    limit: Duration,
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let (done, result) = channel();
    thread::spawn(move || done.send(work()));
    result.recv_timeout(limit).unwrap_or_else(|e| {
        Err(match e {
            RecvTimeoutError::Timeout => format!("not done after {limit:?}"),
            RecvTimeoutError::Disconnected => "it panicked".into(),
        })
    })
}

/// Runs `check` on the output `find` gives, and puts its volume back whether
/// the check passes, fails, panics or hangs. Without an output it never runs.
pub fn with_the_volume_put_back(
    find: impl FnOnce() -> Result<Arc<dyn Speaker>, String> + Send + 'static,
    limit: Duration,
    check: impl FnOnce(&Guard) -> Result<(), String> + Send + 'static,
) -> Result<(), String> {
    let guard = within(LOOK_LIMIT, move || {
        let speaker = find()?;
        let mut guard = Guard {
            before: speaker.sound()?,
            speaker,
            over: Arc::default(),
        };
        guard.before = guard.say("BEFORE")?;
        Ok(guard)
    })
    .map_err(|e| format!("NOT RUN, nothing was changed: no sound output to use ({e})"))?;

    let checking = guard.clone();
    let checked = within(limit, move || check(&checking));
    if let Err(e) = &checked {
        println!("The check did not pass: {e}");
    }
    let before = guard.before;
    let back = within(LOOK_LIMIT, move || guard.put_back());
    if let Err(e) = &back {
        println!("NOT PUT BACK: {e}. Set it by hand: {}", told(before));
    }
    checked.and(back)
}

/// Where Church Hub, then a person, set the volume, in percent. A muted output
/// can go up a little without a sound; any other only goes down.
fn levels(before: Sound) -> Result<(u8, u8), String> {
    let part = |of: f32| (before.volume * of * 100.0).round() as u8;
    match before {
        Sound { muted: true, .. } => Ok((20, 30)),
        Sound { volume, .. } if volume >= 0.1 => Ok((part(0.5), part(0.8))),
        _ => Err("NOT RUN, nothing was changed: under 10% and not muted".into()),
    }
}

/// Church Hub moves the volume and the computer shows it; then a person moves
/// it and Church Hub is told.
pub fn follow_each_other(guard: &Guard, church_hubs_way: OpenOutput) -> Result<(), String> {
    let (ours, theirs) = levels(guard.before)?;
    let church_hub = SystemVolume::of(guard.around(church_hubs_way));

    if guard.before.muted {
        // The smallest raise first: should it unmute, it does so at 1%.
        guard.change(|| guard.speaker.set_volume(0.01))?;
        thread::sleep(SETTLES);
        guard.keep_muted()?;
        guard.say("DURING, at 1%")?;
    }

    church_hub.read()?;
    let set = church_hub.set(ours)?;
    let shown = guard.say(&format!("DURING, Church Hub set {ours}%"))?;
    if (shown.volume * 100.0 - f32::from(ours)).abs() > 2.0 {
        return Err("the computer did not follow Church Hub".into());
    }
    if church_hub.wait_for_change(set.version, SHORT)? != set {
        return Err("its own change came back to Church Hub".into());
    }

    let person = guard.clone();
    let moved = thread::spawn(move || {
        thread::sleep(Duration::from_millis(300));
        person.change(|| person.speaker.set_volume(f32::from(theirs) / 100.0))
    });
    let heard = church_hub.wait_for_change(set.version, LONG)?;
    moved.join().map_err(|_| "the person's move panicked")??;
    guard.say(&format!(
        "DURING, a person set {theirs}%, Church Hub was told {}%",
        heard.level
    ))?;
    if heard.version == set.version || heard.level.abs_diff(theirs) > 2 {
        return Err("Church Hub did not follow the computer".into());
    }
    Ok(())
}
