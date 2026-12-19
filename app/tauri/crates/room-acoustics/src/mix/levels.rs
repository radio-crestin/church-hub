//! A track's levels over time: noise floor, how much of it plays, clipping and a gate's behaviour.

use crate::dsp::stats::median;

/// A hop at or under this is digital silence: a gate or an expander closed, or a muted send.
pub const CLOSED_DB: f64 = -90.0;
/// A sample at or over this is clipped (24-bit full scale, less a step).
const CLIP: f32 = 0.9995;

pub struct Levels {
    /// The quietest tenth of the hops, in dBFS: the noise between phrases.
    pub noise_floor_db: f64,
    /// Where the track counts as playing: 12 dB over its noise, and at least -70 dBFS.
    pub active_db: f64,
    /// Share of hops that play.
    pub active_share: f64,
    pub clipped_samples: usize,
    /// Runs of three or more clipped samples in a row: real clipping, not one full-scale peak.
    pub clipped_runs: usize,
    /// Share of hops at digital silence, and how often it opened from there (a gate's work).
    pub closed_share: f64,
    pub openings: usize,
}

fn percentile(values: &[f64], share: f64) -> f64 {
    if values.is_empty() {
        return f64::NEG_INFINITY;
    }
    let mut sorted = values.to_vec();
    sorted.sort_by(f64::total_cmp);
    sorted[((sorted.len() - 1) as f64 * share).round() as usize]
}

pub fn levels(samples: &[f32], hop_db: &[f64]) -> Levels {
    let noise_floor_db = percentile(hop_db, 0.1);
    let active_db = (noise_floor_db + 12.0).max(-70.0);
    let hops = hop_db.len().max(1) as f64;
    let closed: Vec<bool> = hop_db.iter().map(|&db| db <= CLOSED_DB).collect();
    let openings = closed.windows(2).filter(|pair| pair[0] && !pair[1]).count();
    let (mut clipped_samples, mut clipped_runs, mut run) = (0, 0, 0);
    for &s in samples {
        if s.abs() >= CLIP {
            clipped_samples += 1;
            run += 1;
            if run == 3 {
                clipped_runs += 1;
            }
        } else {
            run = 0;
        }
    }
    Levels {
        noise_floor_db,
        active_db,
        active_share: hop_db.iter().filter(|&&db| db >= active_db).count() as f64 / hops,
        clipped_samples,
        clipped_runs,
        closed_share: closed.iter().filter(|&&c| c).count() as f64 / hops,
        openings,
    }
}

/// The median of the hops that play, in dBFS: the level a channel sits at while it plays.
pub fn playing_db(hop_db: &[f64], active_db: f64) -> f64 {
    let playing: Vec<f64> = hop_db.iter().copied().filter(|&db| db >= active_db).collect();
    if playing.is_empty() {
        f64::NEG_INFINITY
    } else {
        median(&playing)
    }
}
