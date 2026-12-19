//! Where the shared audio blocks and doorbells live ("<pid>-<n>.shm", "<pid>-<n>.bell"): a folder only this
//! user can enter, so another account can't read the audio, ring the doorbell or plant a file or a link under a
//! name the engine is about to use. Linux and the BSDs: `$XDG_RUNTIME_DIR/church-hub-plugins` when the session
//! has one, else `church-hub-plugins-<uid>` in the temporary folder (macOS: the user's own `$TMPDIR`); Windows:
//! `church-hub-plugins` in the user's own temporary folder.

use std::io;
use std::path::{Path, PathBuf};

/// The folder, made private if it isn't there yet; refused when it is there but isn't this user's own (another
/// account's, a link, open to others). The first call removes what an engine left when it was killed.
pub fn scratch_dir() -> io::Result<PathBuf> {
    static SWEPT: std::sync::Once = std::sync::Once::new();
    let dir = folder();
    make_private(&dir)?;
    SWEPT.call_once(|| sweep(&dir));
    Ok(dir)
}

#[cfg(unix)]
fn folder() -> PathBuf {
    match std::env::var_os("XDG_RUNTIME_DIR").map(PathBuf::from) {
        Some(runtime) if runtime.is_absolute() && runtime.is_dir() => runtime.join("church-hub-plugins"),
        _ => std::env::temp_dir().join(format!("church-hub-plugins-{}", unsafe { libc::getuid() })),
    }
}

#[cfg(windows)]
fn folder() -> PathBuf {
    std::env::temp_dir().join("church-hub-plugins")
}

/// Creates `dir` (mode 0700), or checks the one there: a real folder, this user's, which no one else may enter
/// (one of ours with wider rights is narrowed).
#[cfg(unix)]
pub(crate) fn make_private(dir: &Path) -> io::Result<()> {
    use std::os::unix::fs::{DirBuilderExt, MetadataExt, PermissionsExt};
    match std::fs::DirBuilder::new().mode(0o700).create(dir) {
        Err(e) if e.kind() != io::ErrorKind::AlreadyExists => return Err(e),
        _ => {}
    }
    let meta = std::fs::symlink_metadata(dir)?;
    let refuse = |why: &str| Err(io::Error::new(io::ErrorKind::PermissionDenied, format!("{} {why}: not using it", dir.display())));
    if !meta.file_type().is_dir() {
        return refuse("isn't a folder");
    }
    if meta.uid() != unsafe { libc::getuid() } {
        return refuse("belongs to another user");
    }
    if meta.mode() & 0o077 != 0 {
        std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700))?;
    }
    Ok(())
}

/// The user's own temporary folder is private already.
#[cfg(windows)]
pub(crate) fn make_private(dir: &Path) -> io::Result<()> {
    std::fs::create_dir_all(dir)
}

/// Removes the files of engines that are gone (and this process's own from before: the first call comes before it
/// made any).
fn sweep(dir: &Path) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        let Some(pid) = name.split('-').next().and_then(|p| p.parse::<u32>().ok()) else { continue };
        if pid == std::process::id() || !process_alive(pid) {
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

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;

    fn place(name: &str) -> PathBuf {
        let base = std::env::temp_dir().join(format!("plugin-protocol-scratch-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(&base).unwrap();
        base
    }

    #[test]
    fn the_folder_is_made_private_and_one_of_ours_too_open_is_narrowed() {
        let base = place("mode");
        let dir = base.join("new");
        make_private(&dir).unwrap();
        assert_eq!(std::fs::metadata(&dir).unwrap().permissions().mode() & 0o777, 0o700);
        std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o777)).unwrap();
        make_private(&dir).unwrap();
        assert_eq!(std::fs::metadata(&dir).unwrap().permissions().mode() & 0o777, 0o700);
        let _ = std::fs::remove_dir_all(base);
    }

    #[test]
    fn a_link_or_a_file_in_its_place_is_refused() {
        let base = place("link");
        let elsewhere = base.join("elsewhere");
        std::fs::create_dir(&elsewhere).unwrap();
        let link = base.join("link");
        std::os::unix::fs::symlink(&elsewhere, &link).unwrap();
        assert_eq!(make_private(&link).unwrap_err().kind(), io::ErrorKind::PermissionDenied);
        let file = base.join("file");
        std::fs::write(&file, b"").unwrap();
        assert_eq!(make_private(&file).unwrap_err().kind(), io::ErrorKind::PermissionDenied);
        let _ = std::fs::remove_dir_all(base);
    }
}
