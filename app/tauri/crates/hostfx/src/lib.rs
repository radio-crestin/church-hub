//! Church Hub's Host FX engine: effects on the console's USB audio, run on the Church Hub computer and
//! inserted into console channels (or fed from FX sends) over USB.
//!
//! - `plugin`: the trait an effect implements (process, latency, params, state) and the test effects;
//!   `fx` and `dsp`: the built-in effects.
//! - `processor`: the audio thread: up to 64 slots, each a chain of up to 8 effects, lock-free commands,
//!   glitch-free changes, passthrough, taps and the latency ping.
//! - `engine`: the control side: slots, chains, parameters, installed plug-ins, the ping, status and events.
//! - `commands`: the `fx.*` actions of the audio daemon, as JSON.
//! - `hosted`: the user's installed VST3 and CLAP plug-ins, each in its own plug-in host process.
//! - `io`: the audio daemon's streams the engine runs on (audio-io's, through church-hub-audio's `fx` module).
//! - `realtime`, `denormals` (audio-io's): what an audio thread needs.

// The DSP indexes several per-channel arrays in step; `ort`'s builder errors are its own.
#![allow(clippy::needless_range_loop, clippy::result_large_err)]

pub mod commands;
pub mod config;
pub mod dsp;
pub mod engine;
pub mod fx;
pub mod hosted;
pub mod io;
pub mod ping;
pub mod plugin;
pub mod processor;
pub mod realtime;

pub use audio_io::denormals;
pub use config::{EffectConfig, Settings, SlotConfig};
pub use engine::Engine;
pub use processor::SlotKind;

#[cfg(test)]
#[global_allocator]
static ALLOCATOR: assert_no_alloc::AllocDisabler = assert_no_alloc::AllocDisabler;
