//! The computer's own volume, for the music player to keep the same as its
//! own (Settings > Music): read, set, and followed as somebody else moves it.
//!
//! Every set and every change from outside raises the version, so whoever
//! follows it can tell an old answer from a new one, and is only told of the
//! changes it did not make itself: the two never chase each other.

mod output;
#[cfg(windows)]
mod windows_output;

use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

pub use output::{OpenOutput, Output};
#[cfg(windows)]
pub use windows_output::open as open_windows_output;

/// How often the volume is read while somebody waits for it to change.
const LOOK_EVERY: Duration = Duration::from_millis(100);
/// A set glides there in steps this small, in percent, this far apart.
const GLIDE_STEP: f32 = 10.0;
const GLIDE_EVERY: Duration = Duration::from_millis(10);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Reading {
    /// In percent, as Windows shows it.
    pub level: u8,
    pub version: u64,
}

#[derive(Default)]
struct Known {
    level: u8,
    /// What the output says when it is at `level`: it may round it.
    reads: u8,
    /// The output it was read from; none until the first read.
    output: Option<String>,
    version: u64,
    /// The version of the last change that was not made here.
    changed_outside: u64,
}

/// Follows the volume of the output the computer plays through.
pub struct SystemVolume {
    open: OpenOutput,
    known: Mutex<Known>,
}

impl SystemVolume {
    /// The computer's own; none where a system's volume can't be followed.
    pub fn new() -> Option<Self> {
        #[cfg(windows)]
        return Some(Self::of(Box::new(open_windows_output)));
        #[cfg(not(windows))]
        None
    }

    pub fn of(open: OpenOutput) -> Self {
        Self {
            open,
            known: Mutex::new(Known::default()),
        }
    }

    /// The volume now.
    pub fn read(&self) -> Result<Reading, String> {
        let mut known = self.lock();
        self.look(&mut known)?;
        Ok(known.reading())
    }

    /// Moves the volume to `level`, softly.
    pub fn set(&self, level: u8) -> Result<Reading, String> {
        let mut known = self.lock();
        let output = (self.open)()?;
        known.reads = glide(output.as_ref(), level.min(100))?;
        known.level = level.min(100);
        known.output = Some(output.id()?);
        known.version += 1;
        Ok(known.reading())
    }

    /// Waits until somebody else changed the volume after `version`, for
    /// `at_most`; then the volume as it is.
    pub fn wait_for_change(&self, version: u64, at_most: Duration) -> Result<Reading, String> {
        let deadline = Instant::now() + at_most;
        loop {
            {
                let mut known = self.lock();
                self.look(&mut known)?;
                if known.changed_outside > version || Instant::now() >= deadline {
                    return Ok(known.reading());
                }
            }
            std::thread::sleep(LOOK_EVERY);
        }
    }

    /// Takes in what the volume is now. Another output (headphones plugged in)
    /// gets the volume there was, so the sound never jumps with it.
    fn look(&self, known: &mut Known) -> Result<(), String> {
        let output = (self.open)()?;
        let id = output.id()?;
        if known.output.as_ref().is_some_and(|before| *before != id) {
            known.reads = glide(output.as_ref(), known.level)?;
            known.output = Some(id);
            return Ok(());
        }
        let reads = percent(output.volume()?);
        if known.output.is_some() && reads == known.reads {
            return Ok(());
        }
        known.output = Some(id);
        known.level = reads;
        known.reads = reads;
        known.version += 1;
        known.changed_outside = known.version;
        Ok(())
    }

    fn lock(&self) -> MutexGuard<'_, Known> {
        self.known.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

impl Known {
    fn reading(&self) -> Reading {
        Reading {
            level: self.level,
            version: self.version,
        }
    }
}

fn percent(volume: f32) -> u8 {
    (volume.clamp(0.0, 1.0) * 100.0).round() as u8
}

/// Moves the output to `level` in small steps; gives back what it then reads.
fn glide(output: &dyn Output, level: u8) -> Result<u8, String> {
    let from = output.volume()? * 100.0;
    let to = f32::from(level);
    let steps = ((to - from).abs() / GLIDE_STEP).ceil().max(1.0) as u32;
    for step in 1..=steps {
        let at = from + (to - from) * step as f32 / steps as f32;
        output.set_volume(at / 100.0)?;
        if step < steps {
            std::thread::sleep(GLIDE_EVERY);
        }
    }
    Ok(percent(output.volume()?))
}
