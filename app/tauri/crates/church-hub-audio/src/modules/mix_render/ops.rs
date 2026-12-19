//! The processing `acoustics.render` runs, one op at a time over the whole clip, on Host FX's DSP: its state-variable
//! filters (Simper's TPT SVF; a bell or shelf of -g is the exact inverse of one of +g) and its bus compressor's gain
//! computer and ballistics (Giannoulis, Massberg & Reiss); the gate is `gate::Gate`.

use super::gate::Gate;
use church_hub_hostfx::dsp::{db, to_db, Svf, SvfMode};
use church_hub_hostfx::fx::compressor::{gain_reduction, Ballistics};
use room_acoustics::{Result, UserError};
use serde::Deserialize;

/// A filter's Q when none is given: Butterworth.
const BUTTERWORTH_Q: f32 = std::f32::consts::FRAC_1_SQRT_2;

#[derive(Deserialize, Debug, Clone)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Op {
    Gain {
        db: f32,
    },
    Highpass {
        hz: f32,
        q: Option<f32>,
    },
    Lowpass {
        hz: f32,
        q: Option<f32>,
    },
    Bell {
        hz: f32,
        db: f32,
        q: f32,
    },
    Lowshelf {
        hz: f32,
        db: f32,
        q: f32,
    },
    Highshelf {
        hz: f32,
        db: f32,
        q: f32,
    },
    #[serde(rename_all = "camelCase")]
    Compressor {
        threshold_db: f32,
        ratio: f32,
        attack_ms: f32,
        release_ms: f32,
        knee_db: Option<f32>,
        makeup_db: Option<f32>,
    },
    #[serde(rename_all = "camelCase")]
    Gate {
        threshold_db: f32,
        range_db: f32,
        attack_ms: f32,
        hold_ms: f32,
        release_ms: f32,
    },
}

type Processor = Box<dyn FnMut(f32) -> f32>;

fn filter(mode: SvfMode, hz: f32, q: f32, gain_db: f32, rate: f32) -> Result<Processor> {
    if !(hz > 0.0 && q > 0.0 && gain_db.is_finite()) {
        return Err(UserError(format!(
            "A filter at {hz} Hz, Q {q}, {gain_db} dB: hz and q are over 0"
        ))
        .into());
    }
    let mut svf = Svf::new(mode, hz, q, gain_db, rate);
    Ok(Box::new(move |x| svf.process(x)))
}

impl Op {
    /// The op as a per-sample function at `rate`; a bad value is the request's error.
    pub fn processor(&self, rate: f32) -> Result<Processor> {
        match *self {
            Op::Gain { db: gain } => {
                if !gain.is_finite() {
                    return Err(UserError("A gain's db is a number".into()).into());
                }
                let gain = db(gain);
                Ok(Box::new(move |x| x * gain))
            }
            Op::Highpass { hz, q } => {
                filter(SvfMode::HighPass, hz, q.unwrap_or(BUTTERWORTH_Q), 0.0, rate)
            }
            Op::Lowpass { hz, q } => {
                filter(SvfMode::LowPass, hz, q.unwrap_or(BUTTERWORTH_Q), 0.0, rate)
            }
            Op::Bell { hz, db, q } => filter(SvfMode::Bell, hz, q, db, rate),
            Op::Lowshelf { hz, db, q } => filter(SvfMode::LowShelf, hz, q, db, rate),
            Op::Highshelf { hz, db, q } => filter(SvfMode::HighShelf, hz, q, db, rate),
            Op::Compressor {
                threshold_db,
                ratio,
                attack_ms,
                release_ms,
                knee_db,
                makeup_db,
            } => {
                if !(ratio >= 1.0
                    && attack_ms >= 0.0
                    && release_ms >= 0.0
                    && threshold_db.is_finite())
                {
                    return Err(UserError(
                        "A compressor's ratio is 1 or more, its times 0 ms or more".into(),
                    )
                    .into());
                }
                let (knee, makeup) = (knee_db.unwrap_or(0.0).max(0.0), makeup_db.unwrap_or(0.0));
                let mut ballistics = Ballistics::default();
                ballistics.set(attack_ms * 0.001, release_ms * 0.001, None, rate);
                Ok(Box::new(move |x| {
                    let reduction = ballistics.process(gain_reduction(
                        to_db(x.abs()),
                        threshold_db,
                        ratio,
                        knee,
                    ));
                    x * db(makeup - reduction)
                }))
            }
            Op::Gate {
                threshold_db,
                range_db,
                attack_ms,
                hold_ms,
                release_ms,
            } => {
                if !(range_db >= 0.0
                    && attack_ms >= 0.0
                    && hold_ms >= 0.0
                    && release_ms >= 0.0
                    && threshold_db.is_finite())
                {
                    return Err(UserError("A gate's range and times are 0 or more".into()).into());
                }
                let mut gate =
                    Gate::new(threshold_db, range_db, attack_ms, hold_ms, release_ms, rate);
                Ok(Box::new(move |x| gate.process(x)))
            }
        }
    }
}
