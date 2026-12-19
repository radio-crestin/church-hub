//! Windows: the plug-in host processes go in a job object that kills them when this process's handle to it closes,
//! which Windows does when the engine exits or crashes, whatever a host's main thread is doing. Unix hosts watch
//! their parent themselves (`plugin_host::lifetime`).

use std::process::Child;

/// Puts `child` (a plug-in host, a scan) in the job that ends with this process. Logged, not fatal, if Windows
/// refuses (the host still ends when its stdin closes).
#[cfg(windows)]
pub fn kill_with_engine(child: &Child) {
    use std::os::windows::io::AsRawHandle;
    use std::sync::OnceLock;
    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE};
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation, SetInformationJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };

    struct Job(HANDLE);
    // A kernel handle, used from any thread; never closed (it closes with the process, which is the point).
    unsafe impl Send for Job {}
    unsafe impl Sync for Job {}

    static JOB: OnceLock<Option<Job>> = OnceLock::new();
    let job = JOB.get_or_init(|| unsafe {
        // Not inheritable: the hosts mustn't hold it open themselves.
        let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
        if job.is_null() {
            eprintln!("hostfx: no job object for the plug-in hosts: {}", std::io::Error::last_os_error());
            return None;
        }
        let mut limits: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
        limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        let size = std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32;
        if SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits as *const _ as *const std::ffi::c_void, size) == 0 {
            eprintln!("hostfx: the plug-in hosts' job object refused kill-on-close: {}", std::io::Error::last_os_error());
            CloseHandle(job);
            return None;
        }
        Some(Job(job))
    });
    if let Some(job) = job {
        if unsafe { AssignProcessToJobObject(job.0, child.as_raw_handle() as HANDLE) } == 0 {
            eprintln!("hostfx: a plug-in host stays out of the job object: {}", std::io::Error::last_os_error());
        }
    }
}

#[cfg(not(windows))]
pub fn kill_with_engine(_child: &Child) {}
