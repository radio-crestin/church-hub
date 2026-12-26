//! `devices.*`: the sound cards and the streams open on them.
//! - `devices.list {refresh?}`: every device, the null one last (`refresh` reads the hosts again, after a device
//!   was plugged in).
//! - `devices.streams`: the open streams, with what they run at, their latency and counters.
//! - `devices.practice {inputs}`: what each input of the practice card carries, as `[part, gain]` pairs of the band
//!   (the practice console's routing and mix); `[]`: input n is part n again.

use crate::protocol::{args, Failure};
use crate::registry::{Ctx, Module};
use serde::Deserialize;
use serde_json::{json, Value};

pub struct Devices;

#[derive(Deserialize, Default)]
#[serde(default, deny_unknown_fields)]
struct ListArgs {
    refresh: bool,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct PracticeArgs {
    inputs: Vec<audio_io::practice::Mix>,
}

impl Module for Devices {
    fn namespace(&self) -> &'static str {
        "devices"
    }

    fn handle(&mut self, action: &str, raw: Value, ctx: &mut Ctx) -> Result<Value, Failure> {
        match action {
            "list" => {
                let ListArgs { refresh } = args(raw)?;
                Ok(json!({ "devices": audio_io::list_devices(refresh) }))
            }
            "streams" => Ok(ctx.engine.status()),
            "practice" => {
                let PracticeArgs { inputs } = args(raw)?;
                audio_io::practice::set_inputs(inputs).map_err(Failure::bad_request)?;
                Ok(Value::Null)
            }
            _ => Err(Failure::unknown_action(&format!("devices.{action}"))),
        }
    }
}
