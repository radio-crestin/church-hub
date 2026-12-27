//! The AppImage's video plug-ins. GStreamer lists them before a first video
//! and keeps the list by their path, which is new at every start of an
//! AppImage: it listed them all again each time, one process a plug-in, and
//! the projector stayed black for 13 seconds. Here they have a path that
//! stays and a list of their own, made when the app starts and only when a
//! new version brings other plug-ins.

use std::ffi::{c_char, c_int};
use std::path::{Path, PathBuf};

/// The package's folder, when the app runs from an AppImage.
fn package() -> Option<PathBuf> {
    std::env::var_os("APPDIR")
        .filter(|dir| !dir.is_empty())
        .map(PathBuf::from)
}

/// The path that stays: a link to this start's plug-ins.
fn link(identifier: &str) -> Option<PathBuf> {
    Some(dirs::cache_dir()?.join(identifier).join("video-plugins"))
}

/// Tells the web view's processes where the plug-ins are; before they start,
/// and before any thread that could read the environment.
pub fn set_path(identifier: &str) {
    let (Some(_), Some(link)) = (package(), link(identifier)) else {
        return;
    };
    // Without its folder the package's own paths work, only slower.
    if link
        .parent()
        .map(std::fs::create_dir_all)
        .is_none_or(|made| made.is_err())
    {
        return;
    }
    std::env::set_var("GST_REGISTRY", link.with_extension("list"));
    std::env::set_var("GST_PLUGIN_SYSTEM_PATH_1_0", &link);
    std::env::remove_var("GST_PLUGIN_PATH_1_0");
    // The package's start script asks for a process for each plug-in.
    std::env::remove_var("GST_REGISTRY_REUSE_PLUGIN_SCANNER");
}

/// Lists the plug-ins, off the start's way. Only from the copy that goes on
/// running: a second start would point the link into a package about to close.
pub fn list(identifier: &str) {
    let (Some(package), Some(link)) = (package(), link(identifier)) else {
        return;
    };
    if let Err(err) = point(&link, &package.join("usr/lib/gstreamer-1.0")) {
        let message = format!("[video] could not link the plug-ins: {err}");
        crate::logging::log_line("WARN", &message);
        return;
    }
    std::thread::spawn(|| {
        // In the web view's library, which this process has loaded.
        let init = unsafe { libc::dlsym(libc::RTLD_DEFAULT, c"gst_init".as_ptr()) };
        if !init.is_null() {
            type Init = extern "C" fn(*mut c_int, *mut *mut *mut c_char);
            let init: Init = unsafe { std::mem::transmute(init) };
            init(std::ptr::null_mut(), std::ptr::null_mut());
        }
    });
}

fn point(link: &Path, to: &Path) -> std::io::Result<()> {
    let new = link.with_extension("new");
    let _ = std::fs::remove_file(&new);
    std::os::unix::fs::symlink(to, &new)?;
    std::fs::rename(&new, link)
}
