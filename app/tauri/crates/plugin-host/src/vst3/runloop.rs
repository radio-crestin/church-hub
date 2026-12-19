//! The host's run loop for VST3 plugins on Linux (`Linux::IRunLoop`): a plugin's window draws and
//! takes input from the timers and file descriptors (its X connection) it registers here, which
//! the main thread runs on every tick (`dispatch`, from `Backend::idle`). Plugins find it on the
//! frame around their editor, or on the host context.
//!
//! One per main thread: the plugin registers from its UI thread, which is the main thread.

use crate::fdpoll;
use std::cell::RefCell;
use std::time::{Duration, Instant};
use vst3::Steinberg::Linux::*;
use vst3::Steinberg::*;
use vst3::{ComPtr, ComRef};

struct Timer {
    handler: ComPtr<ITimerHandler>,
    period: Duration,
    due: Instant,
}

#[derive(Default)]
struct Registry {
    handlers: Vec<(ComPtr<IEventHandler>, FileDescriptor)>,
    timers: Vec<Timer>,
}

thread_local! {
    static REGISTRY: RefCell<Registry> = RefCell::default();
}

fn with<T>(f: impl FnOnce(&mut Registry) -> T) -> T {
    REGISTRY.with(|registry| f(&mut registry.borrow_mut()))
}

/// Runs the handlers whose file descriptors are ready and the timers that are due. Handlers may
/// register or unregister (themselves or others) while they run.
pub fn dispatch() {
    let watch: Vec<(i32, i16)> = with(|r| r.handlers.iter().map(|&(_, fd)| (fd, libc::POLLIN)).collect());
    for (fd, _) in fdpoll::ready(&watch) {
        let handlers: Vec<ComPtr<IEventHandler>> = with(|r| r.handlers.iter().filter(|(_, f)| *f == fd).map(|(h, _)| h.clone()).collect());
        for handler in handlers {
            if with(|r| r.handlers.iter().any(|(h, f)| h.as_ptr() == handler.as_ptr() && *f == fd)) {
                unsafe { handler.onFDIsSet(fd) };
            }
        }
    }
    let now = Instant::now();
    let due: Vec<ComPtr<ITimerHandler>> = with(|r| {
        r.timers
            .iter_mut()
            .filter(|t| t.due <= now)
            .map(|t| {
                t.due = now + t.period;
                t.handler.clone()
            })
            .collect()
    });
    for handler in due {
        if with(|r| r.timers.iter().any(|t| t.handler.as_ptr() == handler.as_ptr())) {
            unsafe { handler.onTimer() };
        }
    }
}

/// Lets go of every handler, before the plugin's code goes.
pub fn clear() {
    let registry = with(std::mem::take);
    drop(registry);
}

/// `IRunLoop` for a COM object the plugin can query (the frame, the host context).
///
/// # Safety
/// `handler` is null or a live COM object, as the plugin passes it.
pub unsafe fn register_event_handler(handler: *mut IEventHandler, fd: FileDescriptor) -> tresult {
    let Some(handler) = ComRef::from_raw(handler).map(|h| h.to_com_ptr()) else { return kInvalidArgument };
    with(|r| r.handlers.push((handler, fd)));
    kResultOk
}

pub fn unregister_event_handler(handler: *mut IEventHandler) -> tresult {
    let removed = with(|r| {
        let before = r.handlers.len();
        r.handlers.retain(|(h, _)| h.as_ptr() != handler);
        r.handlers.len() < before
    });
    if removed {
        kResultOk
    } else {
        kInvalidArgument
    }
}

/// # Safety
/// `handler` is null or a live COM object, as the plugin passes it.
pub unsafe fn register_timer(handler: *mut ITimerHandler, milliseconds: TimerInterval) -> tresult {
    let Some(handler) = ComRef::from_raw(handler).map(|h| h.to_com_ptr()) else { return kInvalidArgument };
    let period = Duration::from_millis(milliseconds.max(1));
    with(|r| r.timers.push(Timer { handler, period, due: Instant::now() + period }));
    kResultOk
}

pub fn unregister_timer(handler: *mut ITimerHandler) -> tresult {
    let removed = with(|r| {
        let before = r.timers.len();
        r.timers.retain(|t| t.handler.as_ptr() != handler);
        r.timers.len() < before
    });
    if removed {
        kResultOk
    } else {
        kInvalidArgument
    }
}

/// `IRunLoopTrait` for `$class`, on the registry above.
macro_rules! impl_run_loop {
    ($class:ty) => {
        impl vst3::Steinberg::Linux::IRunLoopTrait for $class {
            unsafe fn registerEventHandler(&self, handler: *mut vst3::Steinberg::Linux::IEventHandler, fd: vst3::Steinberg::Linux::FileDescriptor) -> vst3::Steinberg::tresult {
                $crate::vst3::runloop::register_event_handler(handler, fd)
            }

            unsafe fn unregisterEventHandler(&self, handler: *mut vst3::Steinberg::Linux::IEventHandler) -> vst3::Steinberg::tresult {
                $crate::vst3::runloop::unregister_event_handler(handler)
            }

            unsafe fn registerTimer(&self, handler: *mut vst3::Steinberg::Linux::ITimerHandler, milliseconds: vst3::Steinberg::Linux::TimerInterval) -> vst3::Steinberg::tresult {
                $crate::vst3::runloop::register_timer(handler, milliseconds)
            }

            unsafe fn unregisterTimer(&self, handler: *mut vst3::Steinberg::Linux::ITimerHandler) -> vst3::Steinberg::tresult {
                $crate::vst3::runloop::unregister_timer(handler)
            }
        }
    };
}
pub(crate) use impl_run_loop;
