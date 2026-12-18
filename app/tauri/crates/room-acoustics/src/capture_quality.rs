//! How good a capture is, and for what (scripts/roomacoustics/capture_quality.py).
//!
//! The figure that counts is the IR's own peak-to-noise (reverb.rs `ir_snr`), broadband and per octave band, as REW
//! and ISO 3382 read it: deconvolving a sweep packs its energy into one peak, so the IR stands tens of dB further
//! above its noise than the recording did, and RT60 and dips are judged per band. The recording's ratio is kept as a
//! diagnostic only (`recording_snr_db`).

use crate::reverb::{band_rt60, IrSnr};
use crate::signals::{SweepSpec, PRE_SILENCE_S};
use crate::util::rms_dbfs;

/// ISO 3382-1: the bottom of a decay's evaluation range at least 10 dB above the noise. T20 fits -5..-25 dB of the
/// decay and T30 -5..-35 dB, so a band needs 35 dB (T20) or 45 dB (T30) between its loudest 10 ms and its floor.
pub const T20_PEAK_TO_NOISE_DB: f64 = 35.0;
pub const T30_PEAK_TO_NOISE_DB: f64 = 45.0;

/// A dip deeper than its band's peak-to-noise less this is the noise floor showing through, not the room
/// (measure_analyze leaves it out: analyze.rs `DipLimits`).
pub const DIP_MARGIN_DB: f64 = 10.0;

/// The arrival time and polarity need far less than the RT60: the direct sound standing clear of the floor. The
/// onset is found at a tenth of the peak (-20 dB, timing.rs) and the polarity's clarity window starts 6 ms before
/// it, so the direct sound's 10 ms block wants 20 dB over the floor plus 5 dB for the noise's own peaks.
pub const TIMING_PEAK_TO_NOISE_DB: f64 = 25.0;

/// How long the room gets after the safety ramp's last burst (which only had 0.3 s of silence after it) before the
/// sweep plays. On the XR18 in a hall with an RT60 near 1 s (29 captures, 2026-10-23) the burst's reverb still
/// filled the sweep's 0.2 s pre-silence 7-22 dB (mostly 15-21) over the room's noise, and sank to within 3 dB of it
/// 0.2-0.6 s into the recording on most captures, 1.1 s on the slowest: with this the sweep starts 2 s after the
/// burst (0.3 s + 1.5 s + the pre-silence).
pub const ROOM_SETTLE_S: f64 = 1.5;

/// Longest extra pause between repeated sweeps.
const MAX_REPEAT_GAP_S: f64 = 3.0;

/// What helps a capture, in the order to try it.
pub const WHAT_HELPS: &str =
    "What helps, in order: more repeats or a longer sweep, a quieter moment (HVAC and fans off), then a higher level.";

/// The recording's own ratio (diagnostic only, no warning hangs on it): the sweep's RMS over the RMS of the last
/// 0.5 s of the silence after it (its last half when shorter than 1 s), by when the sweep's reverb is well down.
/// Never the 180 ms before the sweep: those still hold the room's reverb of the safety ramp's last burst.
pub fn recording_snr_db(mic: &[f64], spec: &SweepSpec, fs: u32) -> f64 {
    let samples = |seconds: f64| (seconds * fs as f64) as usize;
    let pre = samples(PRE_SILENCE_S).min(mic.len());
    let sweep_end = (pre + samples(spec.duration_s)).min(mic.len());
    let end = (sweep_end + samples(spec.silence_s)).min(mic.len());
    let noise_start = end.saturating_sub(samples(0.5f64.min(spec.silence_s / 2.0)).max(1)).max(sweep_end);
    rms_dbfs(&mic[pre..sweep_end]) - rms_dbfs(&mic[noise_start..end])
}

/// "63", "63 and 125", "63, 125 and 250".
fn and_list(items: &[String]) -> String {
    match items {
        [] => String::new(),
        [one] => one.clone(),
        [rest @ .., last] => format!("{} and {last}", rest.join(", ")),
    }
}

fn names_and_values(bands: &[&(String, f64)]) -> (String, String) {
    let names: Vec<String> = bands.iter().map(|(b, _)| b.clone()).collect();
    let values: Vec<String> = bands.iter().map(|(_, db)| format!("{db:.0}")).collect();
    (and_list(&names), and_list(&values))
}

/// The bands whose RT60 can't be trusted, the bands that rest on T20 alone, and what that means for dips; None when
/// every band in the sweep the speaker plays clears the T30 mark.
pub fn rt60_warning(snr: &IrSnr) -> Option<String> {
    let short: Vec<&(String, f64)> = snr.played().filter(|(_, db)| *db < T20_PEAK_TO_NOISE_DB).collect();
    let t20: Vec<&(String, f64)> = snr.played().filter(|(_, db)| (T20_PEAK_TO_NOISE_DB..T30_PEAK_TO_NOISE_DB).contains(db)).collect();
    if short.is_empty() && t20.is_empty() {
        return None;
    }
    let mut parts = vec![];
    if !short.is_empty() {
        let (names, values) = names_and_values(&short);
        parts.push(format!("RT60 is unreliable at {names} Hz (IR peak-to-noise {values} dB, under the {T20_PEAK_TO_NOISE_DB:.0} dB even T20 needs)"));
    }
    if !t20.is_empty() {
        let (names, values) = names_and_values(&t20);
        let (lead, label) = if parts.is_empty() { (format!("RT60 at {names} Hz"), "IR peak-to-noise ") } else { (format!("at {names} Hz it"), "") };
        parts.push(format!("{lead} rests on T20 alone ({label}{values} dB, under the {T30_PEAK_TO_NOISE_DB:.0} dB T30 needs)"));
    }
    let fine = snr.played().count() - short.len() - t20.len();
    let rest = if fine > 0 { "; the other bands are fine" } else { "" };
    let weak: Vec<&(String, f64)> = short.iter().chain(&t20).copied().collect();
    let limits: Vec<String> = weak.iter().map(|(b, db)| format!("{:.0} dB at {b} Hz", db - DIP_MARGIN_DB)).collect();
    Some(format!(
        "{}{rest}. Dips deeper than {} are the noise floor, not the room: the analysis leaves them out. {WHAT_HELPS}",
        parts.join("; "),
        and_list(&limits)
    ))
}

/// Whether the direct sound stands clear enough of the floor for its arrival time and polarity.
pub fn timing_warning(snr: &IrSnr) -> Option<String> {
    let db = snr.broadband.filter(|db| *db < TIMING_PEAK_TO_NOISE_DB)?;
    Some(format!(
        "The direct sound barely stands clear of the noise (IR peak-to-noise {db:.0} dB, under {TIMING_PEAK_TO_NOISE_DB:.0} dB): \
         its arrival time and polarity may be off. {WHAT_HELPS}"
    ))
}

/// Extra silence before the next of several sweeps when the room rings longer than the sweep's own silence: the
/// slowest band's RT60 (from the first repeat's IR) times the recording's ratio over 60 dB is how long the sweep's
/// reverb takes to sink into the noise; less the silence after the sweep and the next one's pre-silence, at most 3 s.
pub fn repeat_gap_s(ir: &[f64], fs: u32, peak_index: usize, recording_snr: f64, spec: &SweepSpec) -> f64 {
    let rt = band_rt60(ir, fs, peak_index);
    let slowest = rt.bands.iter().filter_map(|(_, m)| m.rt60).chain(rt.broadband.rt60).fold(0.0, f64::max);
    let decay_s = slowest * recording_snr.max(0.0) / 60.0;
    (decay_s - spec.silence_s - PRE_SILENCE_S).clamp(0.0, MAX_REPEAT_GAP_S)
}

/// How deep a dip each octave band of a speaker's captures can show: its weakest capture's peak-to-noise there, less
/// DIP_MARGIN_DB. Built only from captures that carry the figure (captures before 2026-10-23 don't).
#[derive(Debug, Clone, PartialEq)]
pub struct DipLimits(Vec<(f64, f64)>);

impl DipLimits {
    pub fn of<'a>(snrs: impl IntoIterator<Item = Option<&'a IrSnr>>) -> Option<Self> {
        let mut limits: Vec<(f64, f64)> = vec![];
        for (band, db) in snrs.into_iter().flatten().flat_map(|s| s.bands.iter()) {
            let Ok(centre) = band.parse::<f64>() else { continue };
            let limit = db - DIP_MARGIN_DB;
            match limits.iter_mut().find(|(c, _)| *c == centre) {
                Some(entry) => entry.1 = entry.1.min(limit),
                None => limits.push((centre, limit)),
            }
        }
        (!limits.is_empty()).then_some(Self(limits))
    }

    /// The deepest dip the band nearest `freq_hz` (in octaves) can show, and that band.
    pub fn at(&self, freq_hz: f64) -> (f64, f64) {
        let distance = |c: f64| (freq_hz.max(1.0) / c).log2().abs();
        let &(centre, limit) = self.0.iter().min_by(|a, b| distance(a.0).total_cmp(&distance(b.0))).expect("not empty");
        (limit, centre)
    }

    /// True when a dip `depth_db` deep at `freq_hz` is deeper than its band can show.
    pub fn hides(&self, freq_hz: f64, depth_db: f64) -> bool {
        depth_db > self.at(freq_hz).0
    }
}

/// The problem for dips the capture couldn't show (frequency, depth), or None.
pub fn hidden_dips_problem(name: &str, hidden: &[(f64, f64)], limits: &DipLimits) -> Option<String> {
    if hidden.is_empty() {
        return None;
    }
    let freqs: Vec<String> = hidden.iter().map(|(f, _)| format!("{f:.0}")).collect();
    let mut bands: Vec<(f64, f64)> = hidden.iter().map(|(f, _)| limits.at(*f)).collect();
    bands.dedup();
    let limits: Vec<String> = bands.iter().map(|(limit, centre)| format!("{limit:.0} dB at {centre:.0} Hz")).collect();
    Some(format!(
        "{name}: the dips at {} Hz go deeper than the capture can show (more than {}, the IR's peak-to-noise there less \
         {DIP_MARGIN_DB:.0} dB): left out of the nulls and not corrected. More repeats or a longer sweep would show them.",
        and_list(&freqs),
        and_list(&limits)
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dips_deeper_than_their_band_can_show() {
        let a = snr(&[("63", 31.0), ("125", 60.0)]);
        let b = snr(&[("63", 40.0), ("125", 50.0)]);
        let limits = DipLimits::of([Some(&a), None, Some(&b)]).unwrap();
        assert_eq!(limits.at(70.0), (21.0, 63.0), "the weaker capture counts");
        assert_eq!(limits.at(110.0), (40.0, 125.0));
        assert!(limits.hides(40.0, 25.0) && !limits.hides(40.0, 20.0) && !limits.hides(120.0, 30.0));
        assert_eq!(DipLimits::of([None]), None, "old captures without the figure: nothing is hidden");
        let problem = hidden_dips_problem("Sub", &[(41.0, 25.0), (63.0, 30.0)], &limits).unwrap();
        assert!(problem.starts_with("Sub: the dips at 41 and 63 Hz go deeper than the capture can show (more than 21 dB at 63 Hz"), "{problem}");
    }

    fn snr(bands: &[(&str, f64)]) -> IrSnr {
        IrSnr { broadband: Some(70.0), bands: bands.iter().map(|(b, db)| (b.to_string(), *db)).collect(), unplayed: vec![] }
    }

    #[test]
    fn no_rt60_warning_when_every_band_clears_t30() {
        assert_eq!(rt60_warning(&snr(&[("63", 48.0), ("125", 61.0), ("1000", 70.0)])), None);
    }

    #[test]
    fn the_rt60_warning_names_the_bands_and_what_they_lose() {
        let warning = rt60_warning(&snr(&[("63", 31.0), ("125", 38.0), ("250", 52.0)])).unwrap();
        assert!(warning.starts_with("RT60 is unreliable at 63 Hz (IR peak-to-noise 31 dB"), "{warning}");
        assert!(warning.contains("; at 125 Hz it rests on T20 alone (38 dB"), "{warning}");
        let t20_only = rt60_warning(&snr(&[("63", 41.0), ("125", 60.0)])).unwrap();
        assert!(t20_only.starts_with("RT60 at 63 Hz rests on T20 alone (IR peak-to-noise 41 dB"), "{t20_only}");
        assert!(warning.contains("the other bands are fine"), "{warning}");
        assert!(warning.contains("Dips deeper than 21 dB at 63 Hz and 28 dB at 125 Hz"), "{warning}");
        assert!(warning.ends_with(WHAT_HELPS), "{warning}");
        // A sub doesn't play at 2 kHz: its figure there is no reason to warn.
        let sub = IrSnr { unplayed: vec!["2000".into()], ..snr(&[("63", 60.0), ("2000", 12.0)]) };
        assert_eq!(rt60_warning(&sub), None);
        let two = rt60_warning(&snr(&[("63", 31.0), ("125", 33.0)])).unwrap();
        assert!(two.starts_with("RT60 is unreliable at 63 and 125 Hz (IR peak-to-noise 31 and 33 dB"), "{two}");
        assert!(!two.contains("other bands"), "{two}");
    }

    #[test]
    fn timing_needs_only_the_direct_sound_clear_of_the_floor() {
        assert_eq!(timing_warning(&IrSnr { broadband: Some(40.0), ..IrSnr::default() }), None);
        assert!(timing_warning(&IrSnr { broadband: Some(18.0), ..IrSnr::default() }).unwrap().contains("18 dB"));
    }

    #[test]
    fn the_recording_ratio_reads_its_noise_after_the_sweep() {
        let fs = 1000;
        let spec = SweepSpec { duration_s: 2.0, silence_s: 1.0, ..SweepSpec::default() };
        // A loud tail in the pre-silence (the ramp's reverb) must not count; the end of the silence does.
        let mut mic = vec![0.1; 200];
        mic.extend(vec![1.0; 2000]);
        mic.extend(vec![0.01; 500]);
        mic.extend(vec![0.001; 500]);
        assert!((recording_snr_db(&mic, &spec, fs) - 60.0).abs() < 1e-9);
    }
}
