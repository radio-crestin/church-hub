//! The plugin host's main thread: plugins create their windows and take most calls there. On macOS
//! it runs the app's event loop (NSApplication); elsewhere a loop that runs posted jobs (and, on
//! Windows, the window messages).

pub type Job = Box<dyn FnOnce() + Send>;

/// Runs jobs on the main thread from any thread.
#[derive(Clone)]
pub struct MainHandle {
    #[cfg(not(target_os = "macos"))]
    jobs: std::sync::mpsc::Sender<Job>,
}

#[cfg(target_os = "macos")]
mod imp {
    use super::*;
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSApplication, NSApplicationActivationPolicy};
    use std::ffi::c_void;

    extern "C" {
        static _dispatch_main_q: c_void;
        fn dispatch_async_f(queue: *const c_void, context: *mut c_void, work: extern "C" fn(*mut c_void));
    }

    extern "C" fn trampoline(context: *mut c_void) {
        let job = unsafe { Box::from_raw(context as *mut Job) };
        job();
    }

    impl MainHandle {
        pub fn post(&self, job: Job) {
            let context = Box::into_raw(Box::new(job)) as *mut c_void;
            unsafe { dispatch_async_f(&raw const _dispatch_main_q, context, trampoline) };
        }
    }

    /// Runs `setup` on the main thread, then the event loop for good (jobs end the process).
    pub fn run(setup: impl FnOnce(MainHandle)) -> ! {
        let mtm = MainThreadMarker::new().expect("the plugin host runs on the main thread");
        let app = NSApplication::sharedApplication(mtm);
        // No Dock icon or menu bar of its own: it's part of the app.
        app.setActivationPolicy(NSApplicationActivationPolicy::Accessory);
        setup(MainHandle {});
        app.run();
        std::process::exit(0)
    }
}

#[cfg(not(target_os = "macos"))]
mod imp {
    use super::*;
    use std::sync::mpsc;
    use std::time::Duration;

    impl MainHandle {
        pub fn post(&self, job: Job) {
            let _ = self.jobs.send(job);
        }
    }

    pub fn run(setup: impl FnOnce(MainHandle)) -> ! {
        let (jobs, inbox) = mpsc::channel::<Job>();
        setup(MainHandle { jobs });
        loop {
            pump_window_messages();
            match inbox.recv_timeout(Duration::from_millis(if cfg!(windows) { 5 } else { 50 })) {
                Ok(job) => job(),
                Err(mpsc::RecvTimeoutError::Timeout) => {}
                Err(mpsc::RecvTimeoutError::Disconnected) => std::process::exit(0),
            }
        }
    }

    #[cfg(windows)]
    fn pump_window_messages() {
        use windows_sys::Win32::UI::WindowsAndMessaging::{DispatchMessageW, PeekMessageW, TranslateMessage, MSG, PM_REMOVE};
        unsafe {
            let mut message: MSG = std::mem::zeroed();
            while PeekMessageW(&mut message, std::ptr::null_mut(), 0, 0, PM_REMOVE) != 0 {
                TranslateMessage(&message);
                DispatchMessageW(&message);
            }
        }
    }

    #[cfg(not(windows))]
    fn pump_window_messages() {}
}

pub use imp::run;
