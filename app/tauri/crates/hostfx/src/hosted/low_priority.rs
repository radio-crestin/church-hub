//! Scan probes run below normal priority: a scan during a service must not take CPU from the device callback, the
//! recorder sharing it or the plug-ins already playing.

use std::process::Command;

/// Starts `command`'s process at a lower priority (nice 10 on macOS and Linux, below normal on Windows).
pub fn low_priority(command: &mut Command) -> &mut Command {
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        // SAFETY: setpriority is async-signal-safe and touches only the child about to exec.
        unsafe {
            command.pre_exec(|| {
                libc::setpriority(libc::PRIO_PROCESS, 0, 10);
                Ok(())
            });
        }
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(windows_sys::Win32::System::Threading::BELOW_NORMAL_PRIORITY_CLASS);
    }
    command
}
