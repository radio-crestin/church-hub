//! Small shared helpers (scripts/roomacoustics/util.py): errors, logging, dB conversion, JSON out, WAV I/O.

use serde_json::Value;
use std::fmt;
use std::path::Path;

pub const EPS: f64 = 1e-12;
pub const SPEED_OF_SOUND: f64 = 343.0;

/// An error caused by the request (bad input or a missing file), as opposed to a bug: its message is for the user.
#[derive(Debug)]
pub struct UserError(pub String);

impl fmt::Display for UserError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for UserError {}

pub type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;

pub fn user_error<T>(message: impl Into<String>) -> Result<T> {
    Err(Box::new(UserError(message.into())))
}

thread_local! {
    /// The running action's stop flag (actions::handle_cancellable): set when nobody waits for its answer any more.
    static CANCEL: std::cell::RefCell<Option<std::sync::Arc<std::sync::atomic::AtomicBool>>> = const { std::cell::RefCell::new(None) };
}

/// Runs `work` with `cancel` as this thread's stop flag, which `cancelled` checks.
pub fn with_cancel<T>(cancel: std::sync::Arc<std::sync::atomic::AtomicBool>, work: impl FnOnce() -> T) -> T {
    CANCEL.with(|slot| *slot.borrow_mut() = Some(cancel));
    let result = work();
    CANCEL.with(|slot| *slot.borrow_mut() = None);
    result
}

/// An error once the running action's stop flag is set: the long loops (the eigen-solve's restarts, the analysis'
/// captures and speakers) call it, so work nobody waits for stops instead of holding the process.
pub fn cancelled() -> Result<()> {
    let stop = CANCEL.with(|slot| slot.borrow().as_ref().is_some_and(|flag| flag.load(std::sync::atomic::Ordering::SeqCst)));
    if stop {
        return Err("cancelled: nobody waits for the answer any more".into());
    }
    Ok(())
}

/// A progress note on stderr, shown at the audio process's debug level (CHURCH_HUB_AUDIO_LOG=debug or trace).
pub fn log(message: impl AsRef<str>) {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    let on = ON.get_or_init(|| std::env::var("CHURCH_HUB_AUDIO_LOG").is_ok_and(|v| matches!(v.trim().to_ascii_lowercase().as_str(), "debug" | "trace")));
    if *on {
        eprintln!("[debug] room-acoustics: {}", message.as_ref());
    }
}

/// An error on stderr, at every log level.
pub fn log_error(message: impl AsRef<str>) {
    eprintln!("[error] room-acoustics: {}", message.as_ref());
}

pub fn amp_to_db(x: f64) -> f64 {
    20.0 * x.abs().max(EPS).log10()
}

pub fn power_to_db(p: f64) -> f64 {
    10.0 * p.max(EPS).log10()
}

pub fn db_to_amp(db: f64) -> f64 {
    10f64.powf(db / 20.0)
}

pub fn peak_dbfs(x: &[f64]) -> f64 {
    amp_to_db(x.iter().fold(0.0, |m, v| m.max(v.abs())))
}

pub fn rms_dbfs(x: &[f64]) -> f64 {
    if x.is_empty() {
        return power_to_db(0.0);
    }
    power_to_db(x.iter().map(|v| v * v).sum::<f64>() / x.len() as f64)
}

/// Python's round(value, digits), with non-finite values as null.
pub fn rounded(value: f64, digits: i32) -> Value {
    if !value.is_finite() {
        return Value::Null;
    }
    serde_json::json!(round(value, digits))
}

/// Python's round(value, digits) for digits >= 0: the exact binary value rounded half to even, as CPython does
/// (so round(2.675, 2) is 2.67). Formatting with a precision rounds the same way.
pub fn round(value: f64, digits: i32) -> f64 {
    if !value.is_finite() {
        return value;
    }
    format!("{:.*}", digits.max(0) as usize, value).parse().unwrap_or(value)
}

/// Python rounds halves to even.
pub fn round_half_even(x: f64) -> f64 {
    let r = x.round();
    if (x - x.trunc()).abs() == 0.5 && r % 2.0 != 0.0 {
        r - x.signum()
    } else {
        r
    }
}

pub fn write_json(path: &Path, data: &Value) -> Result<()> {
    std::fs::write(path, serde_json::to_string_pretty(data)?)?;
    Ok(())
}

/// 32-bit float mono WAV, like soundfile's subtype="FLOAT".
pub fn write_wav(path: &Path, data: &[f64], sample_rate: u32) -> Result<()> {
    let spec = hound::WavSpec { channels: 1, sample_rate, bits_per_sample: 32, sample_format: hound::SampleFormat::Float };
    let mut writer = hound::WavWriter::create(path, spec)?;
    for &sample in data {
        writer.write_sample(sample as f32)?;
    }
    writer.finalize()?;
    Ok(())
}

/// The first channel of a WAV as f64 in -1..1, and its sample rate.
pub fn read_wav(path: &Path) -> Result<(Vec<f64>, u32)> {
    if !path.exists() {
        return user_error(format!("WAV file not found: {}", path.display()));
    }
    let mut reader = hound::WavReader::open(path)?;
    let spec = reader.spec();
    let channels = spec.channels as usize;
    let samples: Vec<f64> = match spec.sample_format {
        hound::SampleFormat::Float => reader.samples::<f32>().map(|s| s.map(f64::from)).collect::<std::result::Result<_, _>>()?,
        hound::SampleFormat::Int => {
            let scale = 2f64.powi(spec.bits_per_sample as i32 - 1);
            reader.samples::<i32>().map(|s| s.map(|v| v as f64 / scale)).collect::<std::result::Result<_, _>>()?
        }
    };
    Ok((samples.into_iter().step_by(channels).collect(), spec.sample_rate))
}
