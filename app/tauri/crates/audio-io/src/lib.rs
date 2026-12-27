//! Church Hub's sound card layer, used by the church-hub-audio process (the only one that opens audio devices).
//!
//! - `devices`: every host's devices (CoreAudio, WASAPI, ASIO with the `asio` feature, Linux's sound server or ALSA;
//!   `card` says how each is opened), listed once and kept until refreshed, plus the silent `null` device;
//!   `practice`, the practice mixer's card, opens by id without being listed.
//! - `stream`: one realtime stream per device (input, output or full duplex on one clock) that runs a callback over
//!   planar `f32` blocks (`block`), with its counters (`stats`).
//! - `graph`: the nodes a stream runs (taps, effects), added and removed while it plays, lock-free.
//! - `tap`: copies channels out of the realtime thread into a ring a worker thread reads (recording, meters);
//!   `feed`, its other end, plays frames a worker reads into outputs (playback).
//! - `wav`: 24-bit WAV files that turn into RF64 past 4 GB, and reopen to append; any PCM or float WAV read back.
//!   `syncer` puts them on the disk from a thread of its own, so their writer never waits on a busy disk.
//! - `realtime`, `denormals`: what an audio thread needs (priority, flush-to-zero).
//!
//! The callback path allocates nothing and takes no lock: the tests run it under an allocator that fails on any
//! allocation.

pub mod block;
mod card;
pub mod denormals;
pub mod devices;
mod driver;
mod duplex;
pub mod feed;
pub mod graph;
mod null;
mod planar;
pub mod practice;
pub mod realtime;
pub mod stats;
pub mod stream;
pub mod syncer;
pub mod tap;
pub mod wav;

#[cfg(test)]
mod realtime_tests;

pub use block::{Block, MAX_BLOCK_FRAMES, MAX_CHANNELS};
pub use devices::{find_device_info, list_devices, DeviceInfo};
pub use feed::{Feed, FeedState, FeedWriter};
pub use graph::{Graph, GraphHandle, Node, NodeId};
pub use stats::{StatsSnapshot, StreamStats};
pub use stream::{open_stream, Callback, Latency, Stream, StreamInfo, StreamOptions};
pub use syncer::Syncer;
pub use tap::{Tap, TapCounters, TapReader, TapSource};
pub use wav::{WavReader, WavWriter};

#[cfg(test)]
#[global_allocator]
static ALLOCATOR: assert_no_alloc::AllocDisabler = assert_no_alloc::AllocDisabler;
