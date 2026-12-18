//! The audio daemon's `fx.*` actions: `{id, action, args}` in, the result or an error out. Who may call what is
//! the server's to check (reads, effect control, setup, and admin-only plug-in scans and downloads); the engine
//! trusts its one caller, the server, over stdio.
//!
//! | action | args | result |
//! |---|---|---|
//! | `fx.status` | | the engine, its device and every slot |
//! | `fx.effects` | | the built-in effects: parameters, presets, notes |
//! | `fx.configure` | `{deviceId?, bufferFrames?, sampleRate?, ortLibPath?, modelPath?}` (left out: unchanged; `deviceId: ""` none, `sampleRate: 0` the device's own) | `{}` |
//! | `fx.upsertSlot` | `{slot}` (a `SlotConfig`) | `{}` |
//! | `fx.removeSlot` | `{id}` | `{}` |
//! | `fx.slot` | `{id}` | the slot as the engine has it |
//! | `fx.setChain` | `{slot, chain}` | `{}` |
//! | `fx.setParams` | `{slot, effect, values}` | the values applied |
//! | `fx.applyPreset` | `{slot, effect, preset}` | the values applied |
//! | `fx.setBypass` | `{slot, effect?, bypass}` | `{}` |
//! | `fx.ping` | `{slot, input?, output?}` | the round trip, answered later (`ping`) |
//! | `fx.meters` | `{on}` | `{}`; `fx.meters` events while on |
//! | `fx.plugins` | | the installed plug-ins found (never scans) |
//! | `fx.scanPlugins` | `{force?}` | the catalog; `fx.scanDone` when it ends |
//! | `fx.unblockPlugin` | `{path}` | the catalog |
//! | `fx.setPluginFolders` | `{folders}` | the catalog |
//! | `fx.pluginParams` | `{slot, effect}` | its parameters |
//! | `fx.setPluginParams` | `{slot, effect, values}` | its parameters |
//! | `fx.pluginState` | `{slot, effect}` | `{data}` (its slot must be playing) |
//! | `fx.pluginPresets` | `{slot, effect}` | factory presets and preset files |
//! | `fx.loadPluginPreset` | `{slot, effect, name}` | what loaded |
//! | `fx.savePluginPreset` | `{slot, effect, name}` | the file (its slot must be playing) |
//! | `fx.pluginEditor` | `{slot, effect, open}` | `{}` |
//! | `fx.restartPlugin` | `{slot, effect}` | `{}` |
//!
//! Events: `fx.state` (`{state, device, message}`), `fx.meters` (`{slots}`), `fx.pluginState`
//! (`{slot, effect, state}`), `fx.pluginStatus` (`{slot, effect, status}`, when an installed plug-in starts, runs,
//! crashes or fails), `fx.pluginCrashed` (`{slot, effect, status}`), `fx.scanDone`.
//!
//! The `fx.plugin*` actions but `fx.plugins` and `fx.restartPlugin` wait for the plug-in's host: `plugin_call`
//! checks them and hands back the call, for the daemon to answer later from the host's own request thread.

use crate::config::{EffectConfig, SlotConfig};
use crate::engine::{Engine, PingDone};
use crate::hosted::PluginCall;
use crate::hosted::protocol::ParamSet;
use crate::io::Streams;
use serde::de::DeserializeOwned;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::BTreeMap;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Target {
    slot: String,
    effect: String,
}

/// Runs one `fx.*` action (with or without its `fx.` prefix) on the engine, a plug-in call here and now (waiting
/// for its host); `fx.ping` goes to `ping`.
pub fn handle(engine: &mut Engine, streams: &mut dyn Streams, action: &str, args: Value) -> Result<Value, String> {
    if let Some(call) = plugin_call(engine, action, &args) {
        return call?.run();
    }
    let action = action.strip_prefix("fx.").unwrap_or(action);
    let args = if args.is_null() { json!({}) } else { args };
    let done = |_: ()| json!({});
    match action {
        "status" => value(Ok(engine.status(streams))),
        "effects" => value(Ok(crate::plugin::catalog())),
        "configure" => engine.configure(streams, parse(args)?).map(done),
        "upsertSlot" => {
            #[derive(Deserialize)]
            struct A {
                slot: SlotConfig,
            }
            engine.upsert_slot(streams, parse::<A>(args)?.slot).map(done)
        }
        "removeSlot" => engine.remove_slot(streams, &parse::<Id>(args)?.id).map(done),
        "slot" => value(engine.slot_config(&parse::<Id>(args)?.id)),
        "setChain" => {
            #[derive(Deserialize)]
            struct A {
                slot: String,
                chain: Vec<EffectConfig>,
            }
            let a: A = parse(args)?;
            engine.set_chain(&a.slot, a.chain).map(done)
        }
        "setParams" => {
            #[derive(Deserialize)]
            struct A {
                slot: String,
                effect: String,
                values: BTreeMap<String, f32>,
            }
            let a: A = parse(args)?;
            value(engine.set_params(&a.slot, &a.effect, &a.values))
        }
        "applyPreset" => {
            #[derive(Deserialize)]
            struct A {
                slot: String,
                effect: String,
                preset: String,
            }
            let a: A = parse(args)?;
            value(engine.apply_preset(&a.slot, &a.effect, &a.preset))
        }
        "setBypass" => {
            #[derive(Deserialize)]
            struct A {
                slot: String,
                effect: Option<String>,
                bypass: bool,
            }
            let a: A = parse(args)?;
            engine.set_bypass(&a.slot, a.effect.as_deref(), a.bypass).map(done)
        }
        "meters" => {
            #[derive(Deserialize)]
            struct A {
                on: bool,
            }
            engine.set_metering(parse::<A>(args)?.on);
            Ok(json!({}))
        }
        "plugins" => value(Ok(engine.plugins())),
        "scanPlugins" => {
            #[derive(Deserialize, Default)]
            #[serde(default)]
            struct A {
                force: bool,
            }
            value(engine.scan_plugins(parse::<A>(args)?.force))
        }
        "unblockPlugin" => {
            #[derive(Deserialize)]
            struct A {
                path: String,
            }
            value(engine.unblock_plugin(&parse::<A>(args)?.path))
        }
        "setPluginFolders" => {
            #[derive(Deserialize)]
            struct A {
                folders: Vec<String>,
            }
            value(Ok(engine.set_plugin_folders(parse::<A>(args)?.folders)))
        }
        "restartPlugin" => {
            let t: Target = parse(args)?;
            engine.restart_plugin(&t.slot, &t.effect).map(done)
        }
        other => Err(format!("Unknown action fx.{other}")),
    }
}

/// An action that waits for an installed plug-in's host, checked (its args, its slot and effect) but not run; None:
/// not one of those.
pub fn plugin_call(engine: &Engine, action: &str, args: &Value) -> Option<Result<PluginCall, String>> {
    let action = action.strip_prefix("fx.").unwrap_or(action);
    let args = || if args.is_null() { json!({}) } else { args.clone() };
    let target = || parse::<Target>(args());
    Some(match action {
        "pluginParams" => target().and_then(|t| engine.plugin_params(&t.slot, &t.effect)),
        "setPluginParams" => {
            #[derive(Deserialize)]
            struct A {
                slot: String,
                effect: String,
                values: Vec<ParamSet>,
            }
            parse::<A>(args()).and_then(|a| engine.set_plugin_params(&a.slot, &a.effect, a.values))
        }
        "pluginState" => target().and_then(|t| engine.plugin_state(&t.slot, &t.effect)),
        "pluginPresets" => target().and_then(|t| engine.plugin_presets(&t.slot, &t.effect)),
        "loadPluginPreset" | "savePluginPreset" => {
            #[derive(Deserialize)]
            struct A {
                slot: String,
                effect: String,
                name: String,
            }
            parse::<A>(args()).and_then(|a| match action {
                "loadPluginPreset" => engine.load_plugin_preset(&a.slot, &a.effect, &a.name),
                _ => engine.save_plugin_preset(&a.slot, &a.effect, &a.name),
            })
        }
        "pluginEditor" => {
            #[derive(Deserialize)]
            struct A {
                slot: String,
                effect: String,
                open: bool,
            }
            parse::<A>(args()).and_then(|a| engine.plugin_editor(&a.slot, &a.effect, a.open))
        }
        _ => return None,
    })
}

/// `fx.ping`: reads its args, then starts the measurement with the `done` that `answer_later` gives (the daemon's
/// deferred reply) and returns at once; `done` gets the result or the error from another thread, half a second
/// later (two at most), so the daemon answers the requests after it meanwhile. Bad args fail here, before.
pub fn ping(engine: &mut Engine, args: Value, answer_later: impl FnOnce() -> PingDone) -> Result<(), String> {
    #[derive(Deserialize)]
    struct A {
        slot: String,
        input: Option<u16>,
        output: Option<u16>,
    }
    let a: A = parse(if args.is_null() { json!({}) } else { args })?;
    engine.ping(&a.slot, a.input.zip(a.output), answer_later());
    Ok(())
}

#[derive(Deserialize)]
struct Id {
    id: String,
}

fn value<T: serde::Serialize>(outcome: Result<T, String>) -> Result<Value, String> {
    outcome.and_then(|v| serde_json::to_value(v).map_err(|e| e.to_string()))
}

fn parse<T: DeserializeOwned>(args: Value) -> Result<T, String> {
    serde_json::from_value(args).map_err(|e| format!("Bad arguments: {e}"))
}
