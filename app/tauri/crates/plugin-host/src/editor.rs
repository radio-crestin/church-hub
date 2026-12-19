//! The desktop window a plugin's own editor opens in: an NSWindow on macOS, a plain Win32 window on
//! Windows, an X11 window on Linux (`linux`). Other systems have none: Church Hub shows its own
//! parameter controls there.

use crate::backend::ParentWindow;

#[cfg(target_os = "macos")]
mod imp {
    use super::*;
    use objc2::rc::Retained;
    use objc2::{MainThreadMarker, MainThreadOnly};
    use objc2_app_kit::{NSApplication, NSBackingStoreType, NSWindow, NSWindowStyleMask};
    use objc2_foundation::{NSPoint, NSRect, NSSize, NSString};

    pub struct EditorWindow {
        window: Retained<NSWindow>,
    }

    impl EditorWindow {
        /// A window of the editor's size, centred and in front; returns it and where to embed the editor.
        pub fn open(title: &str, width: u32, height: u32) -> Result<(Self, ParentWindow), String> {
            let mtm = MainThreadMarker::new().ok_or("not on the main thread")?;
            let style = NSWindowStyleMask::Titled | NSWindowStyleMask::Closable | NSWindowStyleMask::Miniaturizable;
            let rect = NSRect::new(NSPoint::new(0.0, 0.0), NSSize::new(width.max(100) as f64, height.max(60) as f64));
            let window = unsafe { NSWindow::initWithContentRect_styleMask_backing_defer(NSWindow::alloc(mtm), rect, style, NSBackingStoreType::Buffered, false) };
            unsafe { window.setReleasedWhenClosed(false) };
            window.setTitle(&NSString::from_str(title));
            let view = window.contentView().ok_or("the window has no content view")?;
            let parent = ParentWindow::Cocoa(Retained::as_ptr(&view) as *mut std::ffi::c_void);
            Ok((Self { window }, parent))
        }

        /// Shows it in front of other apps' windows.
        pub fn show(&self) {
            self.window.center();
            self.front();
        }

        pub fn front(&self) {
            self.window.makeKeyAndOrderFront(None);
            if let Some(mtm) = MainThreadMarker::new() {
                #[allow(deprecated)]
                NSApplication::sharedApplication(mtm).activateIgnoringOtherApps(true);
            }
        }

        pub fn resize(&self, width: u32, height: u32) {
            self.window.setContentSize(NSSize::new(width as f64, height as f64));
        }

        /// False once the user closed it.
        pub fn is_open(&self) -> bool {
            self.window.isVisible()
        }

        pub fn close(&self) {
            self.window.orderOut(None);
            self.window.close();
        }
    }
}

#[cfg(windows)]
mod imp {
    use super::*;
    use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, RECT, WPARAM};
    use windows_sys::Win32::Graphics::Gdi::HBRUSH;
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::WindowsAndMessaging::*;

    const CLASS: &str = "ChurchHubPluginEditor";
    /// Not resizable by the user, as on macOS: the plugin sizes it.
    const STYLE: WINDOW_STYLE = WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX;

    pub struct EditorWindow {
        hwnd: HWND,
    }

    fn wide(text: &str) -> Vec<u16> {
        text.encode_utf16().chain(std::iter::once(0)).collect()
    }

    /// Closing only hides it, so the plugin's view is removed (`Host::tick`) before the window goes.
    unsafe extern "system" fn window_proc(hwnd: HWND, message: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        if message == WM_CLOSE {
            ShowWindow(hwnd, SW_HIDE);
            return 0;
        }
        DefWindowProcW(hwnd, message, wparam, lparam)
    }

    fn register_class() -> Result<(), String> {
        static REGISTERED: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
        let ok = *REGISTERED.get_or_init(|| unsafe {
            let class_name = wide(CLASS);
            let class = WNDCLASSW {
                style: CS_HREDRAW | CS_VREDRAW,
                lpfnWndProc: Some(window_proc),
                cbClsExtra: 0,
                cbWndExtra: 0,
                hInstance: GetModuleHandleW(std::ptr::null()),
                hIcon: std::ptr::null_mut(),
                hCursor: LoadCursorW(std::ptr::null_mut(), IDC_ARROW),
                // COLOR_WINDOW + 1: the system's window background.
                hbrBackground: 6usize as HBRUSH,
                lpszMenuName: std::ptr::null(),
                lpszClassName: class_name.as_ptr(),
            };
            // Windows copies the class name; `class_name` may go after this.
            RegisterClassW(&class) != 0
        });
        if ok {
            Ok(())
        } else {
            Err("The editor window class couldn't be registered".into())
        }
    }

    /// The outer size of a window whose client area is `width` × `height`.
    fn outer_size(width: u32, height: u32) -> (i32, i32) {
        let mut rect = RECT { left: 0, top: 0, right: width as i32, bottom: height as i32 };
        unsafe { AdjustWindowRect(&mut rect, STYLE, 0) };
        (rect.right - rect.left, rect.bottom - rect.top)
    }

    impl EditorWindow {
        /// A window of the editor's size, hidden until `show`; returns it and where to embed the editor.
        pub fn open(title: &str, width: u32, height: u32) -> Result<(Self, ParentWindow), String> {
            register_class()?;
            let (outer_width, outer_height) = outer_size(width.max(100), height.max(60));
            let class_name = wide(CLASS);
            let title = wide(title);
            let hwnd = unsafe {
                CreateWindowExW(0, class_name.as_ptr(), title.as_ptr(), STYLE, CW_USEDEFAULT, CW_USEDEFAULT, outer_width, outer_height, std::ptr::null_mut(), std::ptr::null_mut(), GetModuleHandleW(std::ptr::null()), std::ptr::null())
            };
            if hwnd.is_null() {
                return Err(format!("The editor window couldn't be created: {}", std::io::Error::last_os_error()));
            }
            Ok((Self { hwnd }, ParentWindow::Win32(hwnd)))
        }

        /// Shows it centred, in front of other apps' windows.
        pub fn show(&self) {
            unsafe {
                let mut rect = RECT { left: 0, top: 0, right: 0, bottom: 0 };
                GetWindowRect(self.hwnd, &mut rect);
                let (width, height) = (rect.right - rect.left, rect.bottom - rect.top);
                let x = (GetSystemMetrics(SM_CXSCREEN) - width).max(0) / 2;
                let y = (GetSystemMetrics(SM_CYSCREEN) - height).max(0) / 2;
                SetWindowPos(self.hwnd, std::ptr::null_mut(), x, y, 0, 0, SWP_NOSIZE | SWP_NOZORDER);
            }
            self.front();
        }

        pub fn front(&self) {
            unsafe {
                ShowWindow(self.hwnd, if IsIconic(self.hwnd) != 0 { SW_RESTORE } else { SW_SHOW });
                SetForegroundWindow(self.hwnd);
            }
        }

        pub fn resize(&self, width: u32, height: u32) {
            let (outer_width, outer_height) = outer_size(width, height);
            unsafe { SetWindowPos(self.hwnd, std::ptr::null_mut(), 0, 0, outer_width, outer_height, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE) };
        }

        /// False once the user closed it.
        pub fn is_open(&self) -> bool {
            unsafe { IsWindow(self.hwnd) != 0 && IsWindowVisible(self.hwnd) != 0 }
        }

        pub fn close(&self) {
            unsafe {
                if IsWindow(self.hwnd) != 0 {
                    DestroyWindow(self.hwnd);
                }
            }
        }
    }
}

#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "linux")]
use linux as imp;

#[cfg(not(any(target_os = "macos", windows, target_os = "linux")))]
mod imp {
    use super::*;

    pub struct EditorWindow;

    impl EditorWindow {
        pub fn open(_title: &str, _width: u32, _height: u32) -> Result<(Self, ParentWindow), String> {
            Err("Plug-in windows open on macOS, Windows and Linux; here Church Hub shows the parameters".into())
        }
        pub fn show(&self) {}
        pub fn front(&self) {}
        pub fn resize(&self, _width: u32, _height: u32) {}
        pub fn is_open(&self) -> bool {
            false
        }
        pub fn close(&self) {}
    }
}

pub use imp::EditorWindow;
