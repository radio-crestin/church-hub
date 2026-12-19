//! What a render reports: loudness (EBU R128) for the whole and each part, speech-to-pause ratio, tone, every
//! insert's meters over time and the detection's decisions.

use super::super::super::config::Mode;
use super::super::super::detect::detector::Scores;
use ebur128::EbuR128;
use serde::Serialize;
use std::collections::BTreeMap;
use std::path::PathBuf;

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Loudness {
    pub integrated_lufs: f64,
    pub short_term_median_lufs: f64,
    pub short_term_p10_lufs: f64,
    pub short_term_p90_lufs: f64,
    pub range_lu: f64,
    pub true_peak_dbtp: f64,
    pub seconds: f64,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Speech {
    /// 50 ms frames: median of those above the 60th percentile, and below the 20th (dBFS).
    pub speech_db: f64,
    pub pauses_db: f64,
    pub ratio_db: f64,
    /// Above 5 kHz in the pauses (4th-order high-pass), dBFS: hiss and sibilance left between words.
    pub pauses_above_5k_db: f64,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpanReport {
    pub name: String,
    pub start: f64,
    pub end: f64,
    pub loudness: Loudness,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub speech: Option<Speech>,
    /// Mean spectral density per band relative to 500 Hz-1 kHz, dB: (band, dB).
    pub tone: Vec<(String, f64)>,
    /// The excerpt's file, when it was written.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file: Option<PathBuf>,
}

/// One insert meter reading.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TraceRow {
    pub t: f64,
    pub at: String,
    pub insert: String,
    pub meter: String,
    pub value: f32,
}

/// What the detection decided in one 2 s window.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModeRow {
    pub t: f64,
    pub mode: Mode,
    pub scores: Scores,
    pub room_music: bool,
    pub profile: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderReport {
    pub whole: Loudness,
    pub parts: Vec<SpanReport>,
    pub excerpts: Vec<SpanReport>,
    pub seconds: f64,
    pub sample_rate: u32,
    /// Wall time the mix took, as a share of the audio's duration (0.02 = 2 % of one core).
    pub graph_load: f64,
    /// The slowest 10 ms block, as a share of its 10 ms.
    pub worst_block_load: f64,
    pub latency_samples: usize,
    pub output: PathBuf,
    pub trace: Vec<TraceRow>,
    pub modes: Vec<ModeRow>,
    /// The quiet levels the detection learned (channel name → dB): what a live mix would remember.
    pub quiet_levels: BTreeMap<String, f32>,
}

/// A stereo meter's readings as the report gives them; short-term values every 100 ms after the first 3 s.
pub fn loudness(meter: &EbuR128, short_term: &[f64], seconds: f64) -> Loudness {
    let mut st: Vec<f64> = short_term
        .iter()
        .copied()
        .filter(|v| v.is_finite() && *v > -70.0)
        .collect();
    st.sort_by(f64::total_cmp);
    let pick = |p: f64| {
        st.get(((st.len().max(1) - 1) as f64 * p).round() as usize)
            .copied()
            .unwrap_or(f64::NEG_INFINITY)
    };
    let tp = (0..2)
        .filter_map(|c| meter.true_peak(c).ok())
        .fold(0.0f64, f64::max);
    Loudness {
        integrated_lufs: meter.loudness_global().unwrap_or(f64::NEG_INFINITY),
        short_term_median_lufs: pick(0.5),
        short_term_p10_lufs: pick(0.1),
        short_term_p90_lufs: pick(0.9),
        range_lu: meter.loudness_range().unwrap_or(0.0),
        true_peak_dbtp: 20.0 * tp.max(1e-12).log10(),
        seconds,
    }
}
