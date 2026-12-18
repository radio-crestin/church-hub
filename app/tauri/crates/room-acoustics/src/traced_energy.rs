//! Ray-traced reflections over the room model's surfaces: the sound energy reaching a point per octave band, in
//! 10 ms bins after the direct sound, and the decay times it gives.
//!
//! No ray tracer ships with this crate (Steam Audio comes later, as an admin-only download), so `trace` finds none
//! and every caller keeps its statistical model: Eyring's RT60, and no per-speaker energy-time curves. A tracer
//! plugs in at `trace`, filling the histogram in the units below; the air absorption is added here. It is geometric
//! acoustics only: room modes stay with roommodes.rs, and the named specular paths with geometry.rs.

use crate::geometry::RoomModel;
use crate::util::{Result, SPEED_OF_SOUND};
use crate::vec3::Vec3;

/// The energy histogram's bin.
pub const BIN_S: f64 = 0.01;
/// Air absorption at 20 °C and 50 % relative humidity (ISO 9613-1), dB/km at BANDS.
const AIR_DB_PER_KM: [f64; 6] = [0.44, 1.31, 2.73, 4.66, 9.86, 29.4];
const LEVEL_FIT_DB: (f64, f64) = (-5.0, -25.0);

/// Reflected energy per BANDS band in BIN_S bins, the first starting with the direct sound. In the units of a squared
/// amplitude in which an omnidirectional source's direct sound is 1/d^2 (the image sources' units).
#[derive(Clone, Debug)]
pub struct EnergyHistogram {
    pub bins: Vec<[f64; 6]>,
}

impl EnergyHistogram {
    pub fn duration_s(&self) -> f64 {
        self.bins.len() as f64 * BIN_S
    }

    /// Energy per bin at `t` seconds after the direct sound, interpolated between bin centres; none after the end.
    pub fn energy_at(&self, band: usize, t: f64) -> f64 {
        let x = t / BIN_S - 0.5;
        let last = self.bins.len().saturating_sub(1);
        if self.bins.is_empty() || t >= self.duration_s() {
            return 0.0;
        }
        if x >= last as f64 {
            return self.bins[last][band];
        }
        if x <= 0.0 {
            return self.bins[0][band];
        }
        let (i, frac) = (x.floor() as usize, x.fract());
        self.bins[i][band] * (1.0 - frac) + self.bins[i + 1][band] * frac
    }

    /// RT60 per BANDS band from the Schroeder decay of the histogram (T20: -5 to -25 dB), None where it can't be fitted.
    pub fn rt60(&self) -> [Option<f64>; 6] {
        std::array::from_fn(|band| {
            let mut remaining: Vec<f64> = self.bins.iter().rev().scan(0.0, |sum, b| { *sum += b[band]; Some(*sum) }).collect();
            remaining.reverse();
            let total = *remaining.first()?;
            if total <= 0.0 {
                return None;
            }
            let fit: Vec<(f64, f64)> = remaining
                .iter()
                .enumerate()
                .map(|(i, s)| (i as f64 * BIN_S, 10.0 * (s / total).log10()))
                .filter(|(_, db)| (LEVEL_FIT_DB.1..=LEVEL_FIT_DB.0).contains(db))
                .collect();
            // The end of the histogram truncates the decay: the fit must end well before it.
            if fit.len() < 3 || fit.last()?.0 > 0.8 * self.duration_s() {
                return None;
            }
            let n = fit.len() as f64;
            let (mt, mdb) = (fit.iter().map(|f| f.0).sum::<f64>() / n, fit.iter().map(|f| f.1).sum::<f64>() / n);
            let slope = fit.iter().map(|(t, db)| (t - mt) * (db - mdb)).sum::<f64>() / fit.iter().map(|(t, _)| (t - mt).powi(2)).sum::<f64>();
            (slope < 0.0).then(|| -60.0 / slope)
        })
    }

    /// Air absorption over the distance travelled, given when (seconds after the sound left) the first bin starts.
    fn absorb_air(&mut self, start_s: f64) {
        for (i, bin) in self.bins.iter_mut().enumerate() {
            let metres = SPEED_OF_SOUND * (start_s + (i as f64 + 0.5) * BIN_S);
            for (e, db_per_km) in bin.iter_mut().zip(AIR_DB_PER_KM) {
                *e *= 10f64.powf(-db_per_km * metres / 10_000.0);
            }
        }
    }
}

/// Whether this build traces rays (false: no tracer ships yet).
pub const AVAILABLE: bool = false;

/// The energy an omnidirectional source at `source` reflects to `listener`, over `duration_s` after the direct sound.
pub fn reflected_energy(model: &RoomModel, source: Vec3, listener: Vec3, duration_s: f64) -> Result<Option<EnergyHistogram>> {
    let Some(mut fields) = trace(model, Some(source), &[listener], duration_s)? else { return Ok(None) };
    let mut histogram = fields.remove(0);
    histogram.absorb_air((source - listener).norm() / SPEED_OF_SOUND);
    Ok(Some(histogram))
}

/// The room's reverberation: a source and listener together at each of `points`, the energy averaged over them.
pub fn reverberant_energy(model: &RoomModel, points: &[Vec3], duration_s: f64) -> Result<Option<EnergyHistogram>> {
    let Some(fields) = trace(model, None, points, duration_s)? else { return Ok(None) };
    let mut bins = vec![[0.0; 6]; fields.iter().map(|f| f.bins.len()).max().unwrap_or(0)];
    for field in &fields {
        for (sum, bin) in bins.iter_mut().zip(&field.bins) {
            sum.iter_mut().zip(bin).for_each(|(s, e)| *s += e / fields.len() as f64);
        }
    }
    let mut histogram = EnergyHistogram { bins };
    histogram.absorb_air(0.0);
    Ok(Some(histogram))
}
/// The energy at each listener, from `source` (or from the listener itself, for None): None without a tracer.
fn trace(_: &RoomModel, _: Option<Vec3>, _: &[Vec3], _: f64) -> Result<Option<Vec<EnergyHistogram>>> {
    Ok(None)
}
