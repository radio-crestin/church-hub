//! The updater plugin, set up for the Mac it actually runs on.
//!
//! The plugin picks its manifest entry from the architecture the app was
//! compiled for, so the Intel build installed on an Apple Silicon Mac would
//! ask for `darwin-x86_64` forever and keep running through Rosetta, which
//! macOS 28 no longer offers to apps (Apple's support article 102527). When
//! the Intel build finds itself translated, it asks for the Apple Silicon
//! build instead, whose archive replaces the bundle in place.

use tauri::plugin::TauriPlugin;
use tauri::Runtime;
use tauri_plugin_updater::{Builder, Config};

use crate::logging;

/// The manifest entry of the Apple Silicon build.
const APPLE_SILICON_TARGET: &str = "darwin-aarch64";

/// The plugin, with endpoint, public key and Windows install mode from
/// `plugins.updater` in tauri.conf.json.
pub fn updater_plugin<R: Runtime>() -> TauriPlugin<R, Config> {
    if !runs_under_rosetta() {
        return Builder::new().build();
    }
    logging::log_line(
        "INFO",
        &format!("[updater] Intel build running under Rosetta: updates come from {APPLE_SILICON_TARGET}"),
    );
    // The same version counts too: the move must not wait for the next
    // release, since macOS 28 will not open this build at all.
    Builder::new()
        .target(APPLE_SILICON_TARGET)
        .default_version_comparator(|current, release| release.version >= current)
        .build()
}

/// True when this Intel process runs translated by Rosetta on an Apple
/// Silicon Mac (`sysctl.proc_translated` is 1; it is 0 natively and missing
/// on Macs without Rosetta).
#[cfg(all(target_os = "macos", target_arch = "x86_64"))]
fn runs_under_rosetta() -> bool {
    let mut translated: libc::c_int = 0;
    let mut size = std::mem::size_of::<libc::c_int>();
    // SAFETY: the name is NUL-terminated, and `translated` and `size`
    // describe a buffer of exactly `size` bytes.
    let status = unsafe {
        libc::sysctlbyname(
            c"sysctl.proc_translated".as_ptr(),
            (&mut translated as *mut libc::c_int).cast(),
            &mut size,
            std::ptr::null_mut(),
            0,
        )
    };
    status == 0 && translated == 1
}

#[cfg(not(all(target_os = "macos", target_arch = "x86_64")))]
fn runs_under_rosetta() -> bool {
    false
}
