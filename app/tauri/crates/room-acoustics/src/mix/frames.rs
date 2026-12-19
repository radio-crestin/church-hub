//! One pass over a track in FFT frames: each hop's level, the long-term (Welch) power spectrum of the frames where
//! the track plays, and each frame's third-octave levels (for masking between tracks, which needs them in time).

use super::bands::{band_power, bin_bands, BANDS};
use crate::analyzer::analysis::hanning;
use crate::dsp::fft::rfft;
use crate::util::{cancelled, power_to_db, Result};

/// FFT size: 5.9 Hz bins at 48 kHz, fine enough for a ringing frequency's width.
pub const FFT: usize = 8192;
/// Hop between frames (half the FFT), about 85 ms at 48 kHz.
pub const HOP: usize = FFT / 2;

pub struct Frames {
    /// Each hop's RMS level in dBFS.
    pub hop_db: Vec<f64>,
    /// Mean power per bin over the frames where the track plays (Hann window, one-sided, scaled to dBFS for a sine).
    pub welch: Vec<f64>,
    /// Frames the Welch average took.
    pub welch_frames: usize,
    /// Each frame's level per third-octave band in dBFS.
    pub band_db: Vec<[f32; BANDS]>,
}

/// Each hop's RMS in dBFS (the last, partial hop included when it holds a quarter hop or more).
pub fn hop_levels(samples: &[f32]) -> Vec<f64> {
    samples
        .chunks(HOP)
        .filter(|chunk| chunk.len() >= HOP / 4)
        .map(|chunk| power_to_db(chunk.iter().map(|&s| (s as f64).powi(2)).sum::<f64>() / chunk.len() as f64))
        .collect()
}

/// The frames of `samples`: the Welch average over frames whose louder hop reaches `active_db`.
pub fn analyse_frames(samples: &[f32], rate: u32, hop_db: Vec<f64>, active_db: f64) -> Result<Frames> {
    let window = hanning(FFT);
    // Power scale so a full-scale sine's bin reads 0 dBFS: (2 / sum(w))^2 / 2 for its RMS.
    let scale = 2.0 / window.iter().sum::<f64>();
    let map = bin_bands(FFT, rate);
    let mut welch = vec![0.0; FFT / 2 + 1];
    let mut welch_frames = 0;
    let mut band_db = Vec::new();
    let mut frame = vec![0.0; FFT];
    let mut start = 0;
    while start < samples.len() {
        cancelled()?;
        let end = (start + FFT).min(samples.len());
        for (i, slot) in frame.iter_mut().enumerate() {
            *slot = samples.get(start + i).map_or(0.0, |&s| s as f64) * window[i];
        }
        let power: Vec<f64> = rfft(&frame, FFT).iter().map(|c| (c.norm() * scale).powi(2) / 2.0).collect();
        let bands = band_power(&power, &map);
        band_db.push(bands.map(|p| power_to_db(p) as f32));
        let hop = start / HOP;
        let louder = hop_db.get(hop).copied().unwrap_or(f64::MIN).max(hop_db.get(hop + 1).copied().unwrap_or(f64::MIN));
        if louder >= active_db {
            for (sum, p) in welch.iter_mut().zip(&power) {
                *sum += p;
            }
            welch_frames += 1;
        }
        if end == samples.len() {
            break;
        }
        start += HOP;
    }
    if welch_frames > 0 {
        welch.iter_mut().for_each(|p| *p /= welch_frames as f64);
    }
    Ok(Frames { hop_db, welch, welch_frames, band_db })
}
