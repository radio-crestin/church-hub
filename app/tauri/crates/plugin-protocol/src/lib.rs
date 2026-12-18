//! What Church Hub's Host FX engine and a plug-in host process (`church-hub-plugin-host`) share:
//! kept light (serde, memmap2, libc, windows-sys) so the plug-in host never builds the engine.
//!
//! - `protocol`: the JSON-lines control messages and the shared audio block's header.
//! - `shm`: the shared audio block, a memory-mapped file.
//! - `doorbell`: how the engine wakes the host's audio thread for a block.

pub mod doorbell;
pub mod protocol;
pub mod shm;

use std::path::PathBuf;

/// Where the shared audio blocks and doorbells live ("<pid>-<n>.shm", "<pid>-<n>.bell"). The first
/// call removes those an engine left when it was killed.
pub fn scratch_dir() -> std::io::Result<PathBuf> {
    static SWEPT: std::sync::Once = std::sync::Once::new();
    let dir = std::env::temp_dir().join("church-hub-plugins");
    std::fs::create_dir_all(&dir)?;
    SWEPT.call_once(|| sweep(&dir));
    Ok(dir)
}

fn sweep(dir: &std::path::Path) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        let Some(pid) = name.split('-').next().and_then(|p| p.parse::<u32>().ok()) else { continue };
        if pid != std::process::id() && !process_alive(pid) {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

#[cfg(unix)]
fn process_alive(pid: u32) -> bool {
    // Signal 0 checks without sending; EPERM means it exists but isn't ours.
    unsafe { libc::kill(pid as libc::pid_t, 0) == 0 || std::io::Error::last_os_error().raw_os_error() == Some(libc::EPERM) }
}

#[cfg(windows)]
fn process_alive(_pid: u32) -> bool {
    // A file still open in another process can't be removed anyway.
    false
}
