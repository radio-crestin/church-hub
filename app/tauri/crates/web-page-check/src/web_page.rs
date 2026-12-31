//! The app's own web page code (app/tauri/src/web_page), as it is.

#[path = "../../../src/web_page/blocked_address.rs"]
#[allow(dead_code)]
pub mod blocked_address;
#[path = "../../../src/web_page/cut_out.rs"]
pub mod cut_out;
#[path = "../../../src/web_page/harden.rs"]
pub mod harden;
#[path = "../../../src/web_page/layers.rs"]
pub mod layers;
#[path = "../../../src/web_page/messages.rs"]
#[allow(dead_code)]
pub mod messages;
#[path = "../../../src/web_page/page_proxy.rs"]
pub mod page_proxy;
#[path = "../../../src/web_page/page_volume.rs"]
pub mod page_volume;
pub mod picture {
    /// The app's (src/web_page/picture.rs).
    pub struct Taken {
        pub width: u32,
        pub height: u32,
        pub pixels: crate::screen_capture::frame::Pixels,
    }
}
#[path = "../../../src/web_page/section.rs"]
pub mod section;
#[cfg_attr(target_os = "linux", path = "../../../src/web_page/linux.rs")]
#[cfg_attr(target_os = "macos", path = "../../../src/web_page/macos.rs")]
#[cfg_attr(windows, path = "../../../src/web_page/windows.rs")]
pub mod system;
