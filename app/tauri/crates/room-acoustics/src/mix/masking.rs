//! Masking between tracks: the third-octave bands where two tracks play at once at about the same level, so one
//! hides the other (a bass and a kick at 63 Hz, a vocal and a guitar around 2 kHz).

use super::bands::CENTRES;
use super::TrackMeasures;
use serde::Serialize;

/// Bands looked at: where masking is heard and fixed.
const LOW_HZ: f64 = 63.0;
const HIGH_HZ: f64 = 8000.0;
/// Within this many dB of each other, and each at least this far over its noise floor, they mask.
const CLOSE_DB: f32 = 6.0;
const OVER_NOISE_DB: f32 = 20.0;
/// A band counts when this share of the moments either plays in it, they mask.
const SHARE: f64 = 0.3;
const BANDS_PER_PAIR: usize = 3;
const MOST_PAIRS: usize = 20;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Masked {
    pub hz: f64,
    /// Share of the moments either track plays in this band where both do, within 6 dB.
    pub share: f64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MaskingPair {
    pub a: usize,
    pub b: usize,
    pub bands: Vec<Masked>,
}

pub fn masking(tracks: &[TrackMeasures]) -> Vec<MaskingPair> {
    let mut pairs = Vec::new();
    for a in 0..tracks.len() {
        for b in a + 1..tracks.len() {
            let (ta, tb) = (&tracks[a], &tracks[b]);
            let frames = ta.band_frames.len().min(tb.band_frames.len());
            if frames == 0 {
                continue;
            }
            let (floor_a, floor_b) = (ta.levels.noise_floor_db as f32 + OVER_NOISE_DB, tb.levels.noise_floor_db as f32 + OVER_NOISE_DB);
            let mut bands: Vec<Masked> = CENTRES
                .iter()
                .enumerate()
                .filter(|(_, &hz)| (LOW_HZ..=HIGH_HZ).contains(&hz))
                .filter_map(|(k, &hz)| {
                    let (mut either, mut both) = (0usize, 0usize);
                    for f in 0..frames {
                        let (la, lb) = (ta.band_frames[f][k], tb.band_frames[f][k]);
                        let (pa, pb) = (la >= floor_a, lb >= floor_b);
                        if pa || pb {
                            either += 1;
                        }
                        if pa && pb && (la - lb).abs() <= CLOSE_DB {
                            both += 1;
                        }
                    }
                    let share = both as f64 / either.max(1) as f64;
                    (either >= 4 && share >= SHARE).then(|| Masked { hz, share: (share * 100.0).round() / 100.0 })
                })
                .collect();
            if bands.is_empty() {
                continue;
            }
            bands.sort_by(|x, y| y.share.total_cmp(&x.share));
            bands.truncate(BANDS_PER_PAIR);
            pairs.push(MaskingPair { a, b, bands });
        }
    }
    pairs.sort_by(|x, y| y.bands[0].share.total_cmp(&x.bands[0].share));
    pairs.truncate(MOST_PAIRS);
    pairs
}
