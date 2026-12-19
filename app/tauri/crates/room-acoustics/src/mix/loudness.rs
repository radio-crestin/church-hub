//! EBU R128 / ITU-R BS.1770 loudness of a mono track (the ebur128 crate): integrated, the loudest short-term (3 s)
//! moment, loudness range and true peak.

use crate::util::Result;
use ebur128::{EbuR128, Mode};

pub struct Loudness {
    /// LUFS over the whole window (gated); None when it never rose above the absolute gate (-70 LUFS).
    pub integrated: Option<f64>,
    pub short_term_max: Option<f64>,
    pub range_lu: Option<f64>,
    /// dBTP, 4x oversampled.
    pub true_peak_db: f64,
}

fn finite(value: f64) -> Option<f64> {
    value.is_finite().then_some(value)
}

pub fn loudness(samples: &[f32], rate: u32) -> Result<Loudness> {
    let mut meter = EbuR128::new(1, rate, Mode::I | Mode::S | Mode::LRA | Mode::TRUE_PEAK)?;
    // Short-term loudness read every 100 ms, as a meter shows it.
    let step = (rate / 10).max(1) as usize;
    let mut short_term_max = f64::NEG_INFINITY;
    for chunk in samples.chunks(step) {
        meter.add_frames_f32(chunk)?;
        if let Ok(short) = meter.loudness_shortterm() {
            short_term_max = short_term_max.max(short);
        }
    }
    let peak = meter.true_peak(0)?;
    Ok(Loudness {
        integrated: finite(meter.loudness_global()?),
        short_term_max: finite(short_term_max),
        range_lu: finite(meter.loudness_range()?).filter(|_| samples.len() >= 3 * rate as usize),
        true_peak_db: 20.0 * peak.max(1e-10).log10(),
    })
}
