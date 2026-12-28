//! Cards that aren't there, for tests: the file `CHURCH_HUB_TEST_CARDS` names lists them as JSON (`TestCard`, an
//! array). They are listed and open like any card, each on a clock of its own `ppm` off this computer's, a sine on
//! every input. The file is read again on a refresh, on opening, and while such a card runs: one set to `unplugged`
//! goes away as if its cable were pulled. Without the variable none of this shows or runs.

use crate::devices::{looks_like_mixer, BufferRange, DeviceInfo};
use crate::null::Sound;
use crate::stats::StreamStats;
use serde::Deserialize;
use std::f64::consts::TAU;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

const ENV: &str = "CHURCH_HUB_TEST_CARDS";
const PREFIX: &str = "test:";
/// How often a card that runs looks whether it is still plugged in.
const LOOK: Duration = Duration::from_millis(100);
/// How long a `slow` card takes to open.
const SLOW: Duration = Duration::from_secs(1);

#[derive(Debug, Clone, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct TestCard {
    pub id: String,
    pub name: String,
    pub inputs: u16,
    pub rate: u32,
    /// Input n plays a sine of `hz * n` at `db` (dBFS peak).
    pub hz: f64,
    pub db: f64,
    /// How much faster than this computer's its clock runs, in parts per million.
    pub ppm: f64,
    pub unplugged: bool,
    /// It takes a moment to open, as some real cards do.
    pub slow: bool,
}

impl Default for TestCard {
    fn default() -> Self {
        Self {
            id: String::new(),
            name: "Test card".into(),
            inputs: 1,
            rate: 48_000,
            hz: 440.0,
            db: -12.0,
            ppm: 0.0,
            unplugged: false,
            slow: false,
        }
    }
}

/// The file's cards, unplugged ones too; none without the variable, or before a test has written the file.
fn read() -> Result<Vec<TestCard>, String> {
    let Some(path) = std::env::var_os(ENV) else {
        return Ok(Vec::new());
    };
    let text = match std::fs::read_to_string(&path) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        read => read.map_err(|e| format!("{ENV}: {}: {e}", path.to_string_lossy()))?,
    };
    serde_json::from_str(&text).map_err(|e| format!("{ENV}: {e}"))
}

/// The cards plugged in, for the listing.
pub(crate) fn listed() -> Vec<DeviceInfo> {
    let cards = read().unwrap_or_else(|e| {
        log::error!("{e}");
        Vec::new()
    });
    cards
        .into_iter()
        .filter(|card| !card.unplugged)
        .map(|card| DeviceInfo {
            id: format!("{PREFIX}{}", card.id),
            mixer: looks_like_mixer(&card.name),
            name: card.name,
            host: "Test".into(),
            inputs: card.inputs,
            outputs: 0,
            sample_rates: vec![card.rate],
            default_sample_rate: Some(card.rate),
            buffer_sizes: Some(BufferRange { min: 16, max: 1024 }),
            default_input: false,
            default_output: false,
            notes: Vec::new(),
        })
        .collect()
}

/// The test card `device_id` names, if it is plugged in; None: no test card's id.
pub(crate) fn find(device_id: &str) -> Option<Result<TestCard, String>> {
    std::env::var_os(ENV)?;
    let id = device_id.strip_prefix(PREFIX)?;
    let card = read().and_then(|cards| {
        cards
            .into_iter()
            .find(|card| card.id == id && !card.unplugged)
            .ok_or_else(|| format!("No audio device {device_id}"))
    });
    Some(card)
}

impl TestCard {
    pub fn wait_to_open(&self) {
        if self.slow {
            std::thread::sleep(SLOW);
        }
    }

    pub fn speed(&self) -> f64 {
        1.0 + self.ppm * 1e-6
    }

    pub fn sound(&self) -> Sound {
        let (turns, gain) = (self.hz / f64::from(self.rate), 10f64.powf(self.db / 20.0));
        Box::new(move |input, position, frames| {
            for c in 0..input.channels {
                let turns = turns * (c + 1) as f64;
                for (f, s) in input.channel_mut(c, frames).iter_mut().enumerate() {
                    let phase = (turns * (position + f as u64) as f64).fract();
                    *s = ((phase * TAU).sin() * gain) as f32;
                }
            }
        })
    }
}

/// Watches the file while the card `device_id` runs: unplugged there, the stream is gone and `stop` ends its clock.
pub(crate) fn watch_plug(
    device_id: &str,
    stop: Arc<AtomicBool>,
    stats: Arc<StreamStats>,
) -> Result<(), String> {
    let id = device_id.trim_start_matches(PREFIX).to_string();
    std::thread::Builder::new()
        .name("test card".into())
        .spawn(move || watch(&id, &stop, &stats))
        .map(|_| ())
        .map_err(|e| e.to_string())
}

fn watch(id: &str, stop: &AtomicBool, stats: &StreamStats) {
    while !stop.load(Ordering::Relaxed) {
        std::thread::sleep(LOOK);
        // A file being written can't be read for a moment: that says nothing.
        let gone = read().is_ok_and(|cards| !cards.iter().any(|c| c.id == id && !c.unplugged));
        if gone {
            stats.gone.store(true, Ordering::Relaxed);
            stop.store(true, Ordering::Relaxed);
        }
    }
}
