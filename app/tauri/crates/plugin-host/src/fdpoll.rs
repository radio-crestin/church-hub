//! Which of a plugin's file descriptors are ready now, for the main thread to hand back to it (VST3
//! IRunLoop event handlers, CLAP posix-fd-support). Never waits: the main thread checks them on
//! every tick.

use std::os::unix::io::RawFd;

/// The descriptors in `watch` (each with the `poll` events it waits for) that have an event now,
/// with what happened (`poll`'s revents).
pub fn ready(watch: &[(RawFd, i16)]) -> Vec<(RawFd, i16)> {
    if watch.is_empty() {
        return Vec::new();
    }
    let mut fds: Vec<libc::pollfd> = watch.iter().map(|&(fd, events)| libc::pollfd { fd, events, revents: 0 }).collect();
    let n = unsafe { libc::poll(fds.as_mut_ptr(), fds.len() as libc::nfds_t, 0) };
    if n < 0 {
        eprintln!("plugin host: polling the plugin's files failed: {}", std::io::Error::last_os_error());
        return Vec::new();
    }
    fds.into_iter().filter(|p| p.revents != 0).map(|p| (p.fd, p.revents)).collect()
}

