use objc2_foundation::{NSOperatingSystemVersion, NSProcessInfo};
use objc2_web_kit::WKWebView;
use tauri::{Runtime, Webview};

use super::data_store_delegate::attach_data_store_delegate;
use super::legacy_navigation_hook::add_legacy_key_method;
use super::log::log;

/// Makes WebKit take the WebCrypto master key from the app for this webview,
/// instead of the login keychain. On failure WebKit keeps using the keychain.
pub fn supply_webcrypto_master_key<R: Runtime>(webview: &Webview<R>) {
    let result = webview.with_webview(|platform| {
        let webview = unsafe { &*platform.inner().cast::<WKWebView>() };
        if has_data_store_key_delegate() {
            attach_data_store_delegate(webview);
        } else {
            add_legacy_key_method(webview);
        }
    });
    if let Err(error) = result {
        log("error", &format!("Couldn't reach the webview: {error}"));
    }
}

/// The data store delegate's `webCryptoMasterKey:` came with macOS 15.
fn has_data_store_key_delegate() -> bool {
    let macos_15 = NSOperatingSystemVersion {
        majorVersion: 15,
        minorVersion: 0,
        patchVersion: 0,
    };
    NSProcessInfo::processInfo().isOperatingSystemAtLeastVersion(macos_15)
}
