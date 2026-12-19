//! `broadcast.record`: any probe point of the live mix for some seconds to a 24-bit WAV, then measured (peak,
//! RMS, loudness, true peak) and how many blocks its reader lost. On a thread of its own; the reply is deferred.

use super::super::graph::probe::ProbeReader;
use crate::protocol::Failure;
use crate::respond::Responder;
use audio_io::WavWriter;
use ebur128::{EbuR128, Mode};
use serde_json::json;
use std::path::PathBuf;
use std::time::Duration;

pub fn spawn(
    mut reader: ProbeReader,
    path: PathBuf,
    seconds: f32,
    rate: u32,
    done: impl FnOnce() + Send + 'static,
    responder: Responder,
) {
    let spawned = std::thread::Builder::new()
        .name("broadcast record".into())
        .spawn(move || {
            let outcome = record(&mut reader, &path, seconds, rate);
            done();
            responder.reply(outcome.map_err(Failure::failed));
        });
    if let Err(e) = spawned {
        log::error!("broadcast: no record thread: {e}");
    }
}

fn record(
    reader: &mut ProbeReader,
    path: &PathBuf,
    seconds: f32,
    rate: u32,
) -> Result<serde_json::Value, String> {
    let channels = reader.channels;
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| format!("{}: {e}", dir.display()))?;
    }
    let mut wav = WavWriter::create(path, channels as u16, rate)
        .map_err(|e| format!("{}: {e}", path.display()))?;
    let mut meter = EbuR128::new(channels as u32, rate, Mode::I | Mode::TRUE_PEAK)
        .map_err(|e| e.to_string())?;
    let wanted = (seconds * rate as f32) as usize * channels;
    let (mut written, mut peak, mut power) = (0usize, 0.0f32, 0.0f64);
    let mut buffer = Vec::with_capacity(rate as usize * channels);
    let until = std::time::Instant::now() + Duration::from_secs_f32(seconds + 10.0);
    while written < wanted {
        if std::time::Instant::now() > until {
            return Err("The mix stopped giving audio".into());
        }
        std::thread::sleep(Duration::from_millis(20));
        buffer.clear();
        reader.drain(&mut buffer);
        let take = buffer.len().min(wanted - written);
        let part = &buffer[..take - take % channels];
        if part.is_empty() {
            continue;
        }
        wav.write(part).map_err(|e| e.to_string())?;
        meter.add_frames_f32(part).map_err(|e| e.to_string())?;
        peak = part.iter().fold(peak, |m, x| m.max(x.abs()));
        power += part.iter().map(|x| (*x as f64) * (*x as f64)).sum::<f64>();
        written += part.len();
    }
    wav.finish().map_err(|e| e.to_string())?;
    let db = |x: f64| 20.0 * x.max(1e-10).log10();
    let true_peak = (0..channels)
        .filter_map(|c| meter.true_peak(c as u32).ok())
        .fold(0.0f64, f64::max);
    let lufs = meter.loudness_global().ok().filter(|x| x.is_finite());
    Ok(json!({
        "path": path,
        "seconds": written as f64 / channels as f64 / rate as f64,
        "peakDb": db(peak as f64),
        "rmsDb": db((power / written.max(1) as f64).sqrt()),
        "lufs": lufs,
        "truePeakDbtp": db(true_peak),
        "droppedBlocks": reader.overruns(),
    }))
}
