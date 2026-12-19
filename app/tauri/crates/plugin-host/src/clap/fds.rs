//! The file descriptors a CLAP plugin asked the host to watch (posix-fd-support, Linux): its
//! window's X connection, mostly. The backend checks them on every tick (`ClapBackend::idle`) and
//! hands the ready ones back to the plugin's `on_fd`.

use crate::fdpoll;
use clack_extensions::posix_fd::FdFlags;
use std::os::unix::io::RawFd;

#[derive(Default)]
pub struct Fds {
    watched: Vec<(RawFd, FdFlags)>,
}

impl Fds {
    /// Watches `fd` for `flags`; false if it already is.
    pub fn add(&mut self, fd: RawFd, flags: FdFlags) -> bool {
        if self.watched.iter().any(|(f, _)| *f == fd) {
            return false;
        }
        self.watched.push((fd, flags));
        true
    }

    /// Watches `fd` for `flags` from now on; false if it isn't watched.
    pub fn modify(&mut self, fd: RawFd, flags: FdFlags) -> bool {
        let Some(entry) = self.watched.iter_mut().find(|(f, _)| *f == fd) else { return false };
        entry.1 = flags;
        true
    }

    pub fn remove(&mut self, fd: RawFd) -> bool {
        let before = self.watched.len();
        self.watched.retain(|(f, _)| *f != fd);
        self.watched.len() < before
    }

    /// The watched descriptors with an event now, and which.
    pub fn ready(&self) -> Vec<(RawFd, FdFlags)> {
        let watch: Vec<(RawFd, i16)> = self.watched.iter().map(|&(fd, flags)| (fd, poll_events(flags))).collect();
        fdpoll::ready(&watch).into_iter().map(|(fd, revents)| (fd, flags_of(revents))).collect()
    }
}

fn poll_events(flags: FdFlags) -> i16 {
    let mut events = 0;
    if flags.contains(FdFlags::READ) {
        events |= libc::POLLIN;
    }
    if flags.contains(FdFlags::WRITE) {
        events |= libc::POLLOUT;
    }
    events
}

fn flags_of(revents: i16) -> FdFlags {
    let mut flags = FdFlags::empty();
    if revents & libc::POLLIN != 0 {
        flags |= FdFlags::READ;
    }
    if revents & libc::POLLOUT != 0 {
        flags |= FdFlags::WRITE;
    }
    if revents & (libc::POLLERR | libc::POLLHUP | libc::POLLNVAL) != 0 {
        flags |= FdFlags::ERROR;
    }
    flags
}
