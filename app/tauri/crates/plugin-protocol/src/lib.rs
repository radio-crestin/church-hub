//! What Church Hub's Host FX engine and a plug-in host process (`church-hub-plugin-host`) share:
//! kept light (serde, memmap2, libc, windows-sys) so the plug-in host never builds the engine.
//!
//! - `protocol`: the JSON-lines control messages and the shared audio block's header.
//! - `shm`: the shared audio block, a memory-mapped file.
//! - `doorbell`: how the engine wakes the host's audio thread for a block.
//! - `lines`: reading the protocol's lines with a bound.
//! - `scratch`: the private folder the shared blocks and doorbells live in.

pub mod doorbell;
pub mod lines;
pub mod protocol;
pub mod shm;
mod scratch;

pub use scratch::scratch_dir;
