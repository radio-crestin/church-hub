//! `devices.*`: the sound cards and the streams open on them.
//! - `devices.list {refresh?}`: every device, the null one last (`refresh` reads the hosts again, after a device
//!   was plugged in).
//! - `devices.streams`: the open streams, with what they run at, their latency and counters.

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
            _ => Err(Failure::unknown_action(&format!("devices.{action}"))),
        }
    }
}
