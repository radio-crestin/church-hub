//! The master's loudness (EBU R128: momentary, short-term, integrated, range, true peak), measured after the
//! safety limiter on a thread of its own from a probe, while the mix runs. `broadcast.resetLoudness` restarts the
//! integrated and range measurements (a new service).

use super::super::graph::probe::ProbeReader;
use super::super::run::shared::{Loudness, Shared, SILENT_LUFS};
use ebur128::{EbuR128, Mode};
use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::Duration;

/// How often it reads the probe and updates the values (a meter's 10 Hz).
const EVERY: Duration = Duration::from_millis(100);

pub fn spawn(mut reader: ProbeReader, rate: u32, shared: Arc<Shared>) -> Result<(), String> {
    let mut meter = EbuR128::new(
        2,
        rate,
        Mode::M | Mode::S | Mode::I | Mode::LRA | Mode::TRUE_PEAK,
    )
    .map_err(|e| format!("No loudness meter: {e}"))?;
    std::thread::Builder::new()
        .name("broadcast loudness".into())
        .spawn(move || {
            let mut samples = Vec::with_capacity(rate as usize);
            let mut true_peak = 0.0f64;
            while !shared.stop.load(Ordering::Relaxed) {
                std::thread::sleep(EVERY);
                if shared.reset_loudness.swap(false, Ordering::Relaxed) {
                    meter.reset();
                    true_peak = 0.0;
                }
                samples.clear();
                reader.drain(&mut samples);
                if samples.is_empty() {
                    continue;
                }
                if let Err(e) = meter.add_frames_f32(&samples) {
                    log::warn!("broadcast loudness: {e}");
                    continue;
                }
                for c in 0..2 {
                    if let Ok(peak) = meter.prev_true_peak(c) {
                        true_peak = true_peak.max(peak);
                    }
                }
                let lufs = |v: Result<f64, ebur128::Error>| {
                    v.ok()
                        .filter(|x| x.is_finite())
                        .unwrap_or(SILENT_LUFS)
                        .max(SILENT_LUFS)
                };
                *shared.loudness.lock().expect("loudness lock") = Loudness {
                    momentary_lufs: lufs(meter.loudness_momentary()),
                    short_term_lufs: lufs(meter.loudness_shortterm()),
                    integrated_lufs: lufs(meter.loudness_global()),
                    range_lu: meter
                        .loudness_range()
                        .ok()
                        .filter(|x| x.is_finite())
                        .unwrap_or(0.0),
                    true_peak_dbtp: 20.0 * true_peak.max(1e-10).log10(),
                };
            }
        })
        .map(|_| ())
        .map_err(|e| format!("No loudness thread: {e}"))
}
