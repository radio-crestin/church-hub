//! A recording played into the live broadcast mix in place of some channels' inputs: to hear settings on the
//! stream with no sound in the room. The live inputs still pace the mix (so the output and its failover work as
//! live); the channels the job names mix the recording's tracks instead, and a timeline opens and closes channels
//! as the console did during the recording. The recording is the console's: a channel on another card plays on live,
//! and opens and closes as before.
//!
//! A file thread reads the tracks about a second ahead into a ring (one column per channel it plays); the mix
//! thread takes a block from it for each block it mixes (`Playback::fill`). It ends when it has been played out
//! (`done`) or stopped.

use super::super::config::ChannelConfig;
use super::super::graph::Graph;
use audio_io::WavReader;
use serde::Deserialize;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PlayJob {
    pub name: String,
    /// The recording's tracks (WAV at the mix's rate; a multichannel file plays its channels' average).
    pub tracks: Vec<PathBuf>,
    pub channels: Vec<PlayChannel>,
    /// Seconds into the recording to start from, and to stop at (default: its end).
    #[serde(default)]
    pub start: f64,
    #[serde(default)]
    pub end: Option<f64>,
    /// Which channels are open when; empty: every channel played, throughout.
    #[serde(default)]
    pub timeline: Vec<Cue>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PlayChannel {
    /// The mix's channel, 0-based.
    pub channel: usize,
    /// The track, 0-based in `tracks`.
    pub track: usize,
    #[serde(default)]
    pub trim_db: f32,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Cue {
    /// Seconds into the recording.
    pub at: f64,
    /// The channels open from then on (0-based).
    pub open: Vec<usize>,
}

/// The mix side: the ring the file thread fills, and where it is.
pub struct Playback {
    pub name: String,
    columns: Vec<usize>,
    ring: rtrb::Consumer<f32>,
    /// From when on, which of the console's channels are open.
    cues: Vec<(u64, Vec<(usize, bool)>)>,
    next_cue: usize,
    pub position: u64,
    pub length: u64,
    stop: Arc<AtomicBool>,
    /// Blocks the file thread wasn't ready for (silence then).
    pub starved: u64,
}

impl Playback {
    /// Opens the tracks and starts the file thread. `channels`: the mix's; `rate`: its sample rate.
    pub fn start(
        mut job: PlayJob,
        channels: &[ChannelConfig],
        rate: u32,
    ) -> Result<Box<Self>, String> {
        let live = |c: usize| channels.get(c).is_some_and(|c| c.card != 0);
        job.channels.retain(|c| !live(c.channel));
        if job.channels.is_empty() {
            return Err("Name at least one channel to play".into());
        }
        let mut readers = Vec::with_capacity(job.tracks.len());
        for path in &job.tracks {
            let reader = WavReader::open(path).map_err(|e| format!("{}: {e}", path.display()))?;
            if reader.sample_rate() != rate {
                return Err(format!(
                    "{}: {} Hz, and the mix runs at {rate} Hz",
                    path.display(),
                    reader.sample_rate()
                ));
            }
            readers.push(reader);
        }
        for c in &job.channels {
            if c.channel >= channels.len() || c.track >= readers.len() {
                return Err(format!(
                    "No channel {} or track {} to play",
                    c.channel + 1,
                    c.track + 1
                ));
            }
        }
        let longest = readers.iter().map(WavReader::frames).max().unwrap_or(0);
        let first = ((job.start.max(0.0) * rate as f64) as u64).min(longest);
        let last = job
            .end
            .map_or(longest, |e| ((e * rate as f64) as u64).min(longest));
        for reader in readers.iter_mut() {
            reader.seek(first).map_err(|e| e.to_string())?;
        }
        let width = job.channels.len();
        let (producer, ring) = rtrb::RingBuffer::new(rate as usize * width);
        let stop = Arc::new(AtomicBool::new(false));
        let mut cues: Vec<(u64, Vec<(usize, bool)>)> = job
            .timeline
            .iter()
            .map(|cue| {
                let at = ((cue.at - job.start).max(0.0) * rate as f64) as u64;
                let open = (0..channels.len())
                    .filter(|c| !live(*c))
                    .map(|c| (c, cue.open.contains(&c)))
                    .collect();
                (at, open)
            })
            .collect();
        cues.sort_by_key(|(at, _)| *at);
        let plan: Vec<(usize, f32)> = job
            .channels
            .iter()
            .map(|c| (c.track, 10f32.powf(c.trim_db / 20.0)))
            .collect();
        let total = last.saturating_sub(first);
        let stopping = stop.clone();
        std::thread::Builder::new()
            .name("broadcast playback".into())
            .spawn(move || read_tracks(readers, plan, producer, total, stopping))
            .map_err(|e| format!("No playback thread: {e}"))?;
        Ok(Box::new(Self {
            name: job.name,
            columns: job.channels.iter().map(|c| c.channel).collect(),
            ring,
            cues,
            next_cue: 0,
            position: 0,
            length: total,
            stop,
            starved: 0,
        }))
    }

    /// Puts the next `frames` into the graph's replaced channels and opens or closes channels at the cues.
    /// Allocation-free.
    pub fn fill(&mut self, graph: &mut Graph, frames: usize) {
        while self.next_cue < self.cues.len() && self.cues[self.next_cue].0 <= self.position {
            for (c, open) in &self.cues[self.next_cue].1 {
                graph.set_open(*c, *open);
            }
            self.next_cue += 1;
        }
        let width = self.columns.len();
        let ready = self.ring.slots() >= frames * width;
        if !ready {
            self.starved += 1;
        }
        let chunk = ready
            .then(|| self.ring.read_chunk(frames * width).ok())
            .flatten();
        for (k, &c) in self.columns.iter().enumerate() {
            graph.set_replaced(c, true);
            let out = graph.replacement_mut(c);
            match &chunk {
                Some(chunk) => {
                    let (a, b) = chunk.as_slices();
                    for (i, y) in out[..frames].iter_mut().enumerate() {
                        let at = i * width + k;
                        *y = if at < a.len() { a[at] } else { b[at - a.len()] };
                    }
                }
                None => out[..frames].fill(0.0),
            }
        }
        if let Some(chunk) = chunk {
            chunk.commit_all();
            self.position += frames as u64;
        }
    }

    pub fn done(&self) -> bool {
        self.position >= self.length
    }

    /// Gives the channels back to the card's inputs.
    pub fn release(&self, graph: &mut Graph) {
        for &c in &self.columns {
            graph.set_replaced(c, false);
        }
    }
}

impl Drop for Playback {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
    }
}

/// The file thread: reads each track a block at a time into the ring, a column per played channel.
fn read_tracks(
    mut readers: Vec<WavReader>,
    plan: Vec<(usize, f32)>,
    mut ring: rtrb::Producer<f32>,
    total: u64,
    stop: Arc<AtomicBool>,
) {
    const BLOCK: usize = 4800;
    let width = plan.len();
    let mut mono: Vec<Vec<f32>> = vec![Vec::with_capacity(BLOCK); readers.len()];
    let mut raw = Vec::with_capacity(BLOCK * 2);
    let mut written = 0u64;
    while written < total && !stop.load(Ordering::Relaxed) {
        let frames = BLOCK.min((total - written) as usize);
        if ring.slots() < frames * width {
            std::thread::sleep(Duration::from_millis(20));
            continue;
        }
        for (reader, out) in readers.iter_mut().zip(mono.iter_mut()) {
            raw.clear();
            out.clear();
            let ch = reader.channels().max(1) as usize;
            if let Err(e) = reader.read(frames, &mut raw) {
                log::warn!("broadcast playback: {e}");
            }
            out.extend(
                raw.chunks_exact(ch)
                    .map(|f| f.iter().sum::<f32>() / ch as f32),
            );
            out.resize(frames, 0.0);
        }
        let Ok(chunk) = ring.write_chunk_uninit(frames * width) else {
            continue;
        };
        chunk.fill_from_iter(
            (0..frames)
                .flat_map(|i| plan.iter().map(move |(t, g)| (*t, *g, i)))
                .map(|(t, g, i)| mono[t][i] * g),
        );
        written += frames as u64;
    }
}
