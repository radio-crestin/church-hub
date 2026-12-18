//! Wakes a plugin host's audio thread when a block is waiting: a named pipe (unix) or a named
//! event (Windows). Ringing never blocks, so the engine's audio thread may ring.

use std::io;

/// The engine's side: rings.
pub struct Bell {
    #[cfg(unix)]
    fd: libc::c_int,
    #[cfg(unix)]
    path: std::path::PathBuf,
    #[cfg(windows)]
    handle: windows_sys::Win32::Foundation::HANDLE,
    name: String,
    /// Made the pipe (and removes it), rather than opened the engine's. A Windows event goes with its last handle.
    #[cfg(unix)]
    owner: bool,
}

unsafe impl Send for Bell {}
unsafe impl Sync for Bell {}

/// The host's side: waits for a ring.
pub struct Listener {
    #[cfg(unix)]
    fd: libc::c_int,
    #[cfg(windows)]
    handle: windows_sys::Win32::Foundation::HANDLE,
}

unsafe impl Send for Listener {}

impl Bell {
    /// What the host opens it by (a path or an event name).
    pub fn name(&self) -> &str {
        &self.name
    }
}

#[cfg(unix)]
mod imp {
    use super::*;
    use std::ffi::CString;
    use std::sync::atomic::{AtomicU32, Ordering};

    static NEXT: AtomicU32 = AtomicU32::new(1);

    impl Bell {
        pub fn create() -> io::Result<Self> {
            let dir = crate::scratch_dir()?;
            let path = dir.join(format!("{}-{}.bell", std::process::id(), NEXT.fetch_add(1, Ordering::Relaxed)));
            let c = CString::new(path.to_string_lossy().as_bytes()).map_err(io::Error::other)?;
            // Fails if anything has the name already (the scratch folder's first use cleared ours).
            if unsafe { libc::mkfifo(c.as_ptr(), 0o600) } != 0 {
                return Err(io::Error::last_os_error());
            }
            // Read-write keeps the pipe open whether or not a host is reading, so opening never
            // blocks and writes never fail with "no reader".
            let fd = unsafe { libc::open(c.as_ptr(), libc::O_RDWR | libc::O_NONBLOCK | libc::O_CLOEXEC | libc::O_NOFOLLOW) };
            if fd < 0 {
                let error = io::Error::last_os_error();
                let _ = std::fs::remove_file(&path);
                return Err(error);
            }
            Ok(Self { fd, name: path.to_string_lossy().into_owned(), path, owner: true })
        }

        /// The engine's bell, from the plugin host (to wake its own audio thread).
        pub fn open(name: &str) -> io::Result<Self> {
            let c = CString::new(name).map_err(io::Error::other)?;
            let fd = unsafe { libc::open(c.as_ptr(), libc::O_WRONLY | libc::O_NONBLOCK | libc::O_CLOEXEC | libc::O_NOFOLLOW) };
            if fd < 0 {
                return Err(io::Error::last_os_error());
            }
            Ok(Self { fd, name: name.to_owned(), path: name.into(), owner: false })
        }

        /// Never blocks: a full pipe (a host that stopped reading) just drops the ring.
        #[inline]
        pub fn ring(&self) {
            let byte = 1u8;
            unsafe { libc::write(self.fd, &byte as *const u8 as *const libc::c_void, 1) };
        }
    }

    impl Drop for Bell {
        fn drop(&mut self) {
            unsafe { libc::close(self.fd) };
            if self.owner {
                let _ = std::fs::remove_file(&self.path);
            }
        }
    }

    impl Listener {
        pub fn open(name: &str) -> io::Result<Self> {
            let c = CString::new(name).map_err(io::Error::other)?;
            let fd = unsafe { libc::open(c.as_ptr(), libc::O_RDONLY | libc::O_CLOEXEC | libc::O_NOFOLLOW) };
            if fd < 0 {
                return Err(io::Error::last_os_error());
            }
            Ok(Self { fd })
        }

        /// Waits for at least one ring (several pending rings count as one). False when the
        /// engine is gone.
        pub fn wait(&self) -> bool {
            let mut buffer = [0u8; 64];
            loop {
                let n = unsafe { libc::read(self.fd, buffer.as_mut_ptr() as *mut libc::c_void, buffer.len()) };
                if n > 0 {
                    return true;
                }
                if n == 0 {
                    return false;
                }
                if io::Error::last_os_error().kind() != io::ErrorKind::Interrupted {
                    return false;
                }
            }
        }
    }

    impl Drop for Listener {
        fn drop(&mut self) {
            unsafe { libc::close(self.fd) };
        }
    }
}

#[cfg(windows)]
mod imp {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};
    use windows_sys::Win32::Foundation::{CloseHandle, WAIT_OBJECT_0};
    use windows_sys::Win32::System::Threading::{CreateEventW, OpenEventW, SetEvent, WaitForSingleObject, INFINITE};

    /// The rights to wait on an event and to set it (winnt.h).
    const SYNCHRONIZE: u32 = 0x0010_0000;
    const EVENT_MODIFY_STATE: u32 = 0x0002;

    static NEXT: AtomicU32 = AtomicU32::new(1);

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    impl Bell {
        pub fn create() -> io::Result<Self> {
            let name = format!("Local\\church-hub-plugin-{}-{}", std::process::id(), NEXT.fetch_add(1, Ordering::Relaxed));
            let handle = unsafe { CreateEventW(std::ptr::null(), 0, 0, wide(&name).as_ptr()) };
            if handle.is_null() {
                return Err(io::Error::last_os_error());
            }
            Ok(Self { handle, name })
        }

        pub fn open(name: &str) -> io::Result<Self> {
            let handle = unsafe { OpenEventW(EVENT_MODIFY_STATE, 0, wide(name).as_ptr()) };
            if handle.is_null() {
                return Err(io::Error::last_os_error());
            }
            Ok(Self { handle, name: name.to_owned() })
        }

        #[inline]
        pub fn ring(&self) {
            unsafe { SetEvent(self.handle) };
        }
    }

    impl Drop for Bell {
        fn drop(&mut self) {
            unsafe { CloseHandle(self.handle) };
        }
    }

    impl Listener {
        pub fn open(name: &str) -> io::Result<Self> {
            let handle = unsafe { OpenEventW(SYNCHRONIZE, 0, wide(name).as_ptr()) };
            if handle.is_null() {
                return Err(io::Error::last_os_error());
            }
            Ok(Self { handle })
        }

        pub fn wait(&self) -> bool {
            unsafe { WaitForSingleObject(self.handle, INFINITE) == WAIT_OBJECT_0 }
        }
    }

    impl Drop for Listener {
        fn drop(&mut self) {
            unsafe { CloseHandle(self.handle) };
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_ring_wakes_the_listener_and_rings_never_block() {
        let bell = Bell::create().unwrap();
        let listener = Listener::open(bell.name()).unwrap();
        for _ in 0..100_000 {
            bell.ring(); // far more than a pipe holds: must not block
        }
        assert!(listener.wait());
        let woke = std::thread::spawn(move || listener.wait());
        std::thread::sleep(std::time::Duration::from_millis(20));
        bell.ring();
        assert!(woke.join().unwrap());
    }
}
