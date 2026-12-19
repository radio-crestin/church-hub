//! The protocol's own channel to the engine: the host's original standard output, kept apart from everything a
//! plug-in prints. Called first thing, before any plug-in loads; from then on the process's standard output is its
//! standard error, so a plug-in's banner or debug print (printf, std::cout, Rust's println) lands in the log and
//! never in the engine's reading.

use std::io::Write;

/// The original stdout for the protocol; fd 1 / the standard output handle now point at stderr.
pub fn claim() -> Box<dyn Write + Send> {
    imp::claim().unwrap_or_else(|e| {
        eprintln!("plugin host: couldn't keep the protocol apart from the plug-in's prints ({e}): sharing stdout");
        Box::new(std::io::stdout())
    })
}

#[cfg(unix)]
mod imp {
    use std::os::fd::FromRawFd;

    pub fn claim() -> std::io::Result<Box<dyn std::io::Write + Send>> {
        unsafe {
            // Close-on-exec: a helper process a plug-in starts never holds the protocol open.
            let protocol = libc::fcntl(1, libc::F_DUPFD_CLOEXEC, 3);
            if protocol < 0 {
                return Err(std::io::Error::last_os_error());
            }
            if libc::dup2(2, 1) < 0 {
                let error = std::io::Error::last_os_error();
                libc::close(protocol);
                return Err(error);
            }
            Ok(Box::new(std::fs::File::from_raw_fd(protocol)))
        }
    }
}

#[cfg(windows)]
mod imp {
    use std::os::windows::io::FromRawHandle;
    use windows_sys::Win32::Foundation::{DuplicateHandle, DUPLICATE_SAME_ACCESS, HANDLE, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Console::{GetStdHandle, SetStdHandle, STD_ERROR_HANDLE, STD_OUTPUT_HANDLE};
    use windows_sys::Win32::System::Threading::GetCurrentProcess;

    extern "C" {
        /// The C runtime's dup2 (ucrt, msvcrt): its fd 1 is what printf and std::cout write to.
        fn _dup2(from: i32, to: i32) -> i32;
    }

    pub fn claim() -> std::io::Result<Box<dyn std::io::Write + Send>> {
        unsafe {
            let original = GetStdHandle(STD_OUTPUT_HANDLE);
            if original.is_null() || original == INVALID_HANDLE_VALUE {
                return Err(std::io::Error::other("no standard output"));
            }
            // A copy of our own, not inheritable: the C runtime closes the original when its fd 1 moves.
            let mut protocol: HANDLE = std::ptr::null_mut();
            let process = GetCurrentProcess();
            if DuplicateHandle(process, original, process, &mut protocol, 0, 0, DUPLICATE_SAME_ACCESS) == 0 {
                return Err(std::io::Error::last_os_error());
            }
            // The C runtime loaded now (fd 1), the process's handle (Rust's print, WriteFile, and the C runtime a
            // plug-in links statically, which starts from it when the plug-in loads).
            _dup2(2, 1);
            SetStdHandle(STD_OUTPUT_HANDLE, GetStdHandle(STD_ERROR_HANDLE));
            Ok(Box::new(std::fs::File::from_raw_handle(protocol as _)))
        }
    }
}
