//! How long the host process lives: it ends with the engine even when a plug-in holds its main thread, and a panic
//! on any of its threads (the audio thread included) ends it at once, so the engine sees it gone and restarts it,
//! rather than a host that looks alive while its audio thread is dead.

use std::time::Duration;

/// How often the host checks that the engine is still there.
const PARENT_CHECK: Duration = Duration::from_millis(250);

/// A panic anywhere aborts the process (the engine restarts it and says so). Run before anything else.
pub fn abort_on_panic() {
    let report = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        report(info);
        std::process::abort();
    }));
}

/// Ends the process now, without running the plug-in's exit handlers (one that hangs would keep it alive).
pub fn exit_now() -> ! {
    #[cfg(unix)]
    unsafe {
        libc::_exit(0)
    }
    #[cfg(windows)]
    unsafe {
        use windows_sys::Win32::System::Threading::{GetCurrentProcess, TerminateProcess};
        TerminateProcess(GetCurrentProcess(), 0);
        unreachable!("TerminateProcess returned")
    }
}

/// Ends the process once the engine that started it is gone, whatever the main thread is doing. Unix: its own
/// thread watches the parent (a new parent means the engine died; Linux's PR_SET_PDEATHSIG would fire when the
/// engine's launching thread ends instead, which is right after the start). Windows: the engine puts each host in
/// a job object that kills it when the engine's last handle closes, so nothing to do here.
pub fn exit_with_parent() {
    #[cfg(unix)]
    {
        let parent = unsafe { libc::getppid() };
        if parent == 1 {
            exit_now();
        }
        std::thread::Builder::new()
            .name("plugin-parent-watch".into())
            .spawn(move || loop {
                std::thread::sleep(PARENT_CHECK);
                if unsafe { libc::getppid() } != parent {
                    exit_now();
                }
            })
            .expect("parent watch thread");
    }
    #[cfg(windows)]
    let _ = PARENT_CHECK;
}
