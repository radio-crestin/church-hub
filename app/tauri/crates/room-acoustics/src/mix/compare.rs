//! One channel before and after its processing (pre and post taps, or the input and the strip's output): the gain,
//! the EQ curve, what the compressor and the gate did, read off the two.

use super::bands::{BANDS, CENTRES};
use super::levels::CLOSED_DB;
use super::TrackMeasures;
use crate::dsp::stats::{median, polyfit1};
use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BandChange {
    pub hz: f64,
    pub db: f64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Compare {
    /// Level change while both play: the median over the moments, in dB (a compressor makes it vary).
    pub gain_db: f64,
    /// The EQ: each band's change less the median band's (bands where the pre plays only), ±0.5 dB left out.
    pub eq: Vec<BandChange>,
    /// Peak-to-RMS change: negative when the dynamics were squeezed.
    pub crest_change_db: f64,
    /// Over the louder half of the moments, how much the post rises per dB of pre (1: none); its inverse is a
    /// compression ratio when it is under one.
    pub slope: Option<f64>,
    pub ratio: Option<f64>,
    /// Share of the moments the pre plays where the post is silent: a gate or expander closing on it.
    pub gated_share: f64,
}

fn round1(value: f64) -> f64 {
    (value * 10.0).round() / 10.0
}

pub fn compare(pre: &TrackMeasures, post: &TrackMeasures) -> Compare {
    let bands: Vec<usize> =
        (0..BANDS).filter(|&k| pre.band_db[k] > pre.levels.noise_floor_db + 10.0 && post.band_db[k].is_finite()).collect();
    let changes: Vec<f64> = bands.iter().map(|&k| post.band_db[k] - pre.band_db[k]).collect();
    // The median change is the level's: an EQ moves a few bands, not most of them.
    let level = if changes.is_empty() { 0.0 } else { median(&changes) };
    let eq = bands
        .iter()
        .zip(&changes)
        .map(|(&k, change)| BandChange { hz: CENTRES[k], db: round1(change - level) })
        .filter(|change| change.db.abs() >= 0.5)
        .collect();
    let hops = pre.hop_db.len().min(post.hop_db.len());
    let playing: Vec<(f64, f64)> = (0..hops)
        .map(|h| (pre.hop_db[h], post.hop_db[h]))
        .filter(|(p, _)| *p >= pre.levels.active_db)
        .collect();
    let gated = playing.iter().filter(|(_, q)| *q <= CLOSED_DB).count();
    let open: Vec<(f64, f64)> = playing.iter().copied().filter(|(_, q)| *q > CLOSED_DB).collect();
    let slope = (open.len() >= 8).then(|| {
        let mut louder = open.clone();
        louder.sort_by(|x, y| x.0.total_cmp(&y.0));
        let louder = &louder[louder.len() / 2..];
        let (xs, ys): (Vec<f64>, Vec<f64>) = louder.iter().copied().unzip();
        polyfit1(&xs, &ys).0
    });
    let slope = slope.filter(|s| s.is_finite() && *s > 0.0);
    let differences: Vec<f64> = open.iter().map(|(p, q)| q - p).collect();
    let gain_db = if differences.is_empty() { f64::NAN } else { median(&differences) };
    Compare {
        gain_db: if gain_db.is_finite() { round1(gain_db) } else { 0.0 },
        eq,
        crest_change_db: round1(post.crest_db - pre.crest_db),
        slope: slope.map(|s| (s * 100.0).round() / 100.0),
        ratio: slope.filter(|s| *s < 0.9).map(|s| round1(1.0 / s)),
        gated_share: (gated as f64 / playing.len().max(1) as f64 * 100.0).round() / 100.0,
    }
}
