use std::ptr;

use objc2::ffi::class_addMethod;
use objc2::rc::Retained;
use objc2::runtime::{AnyClass, AnyObject, Imp, Sel};
use objc2::sel;
use objc2_foundation::NSData;
use objc2_web_kit::WKWebView;

use super::log::log;
use super::master_key_data::master_key_data;

/// `WKNavigationDelegatePrivate`'s
/// `- (NSData *)_webCryptoMasterKeyForWebView:(WKWebView *)webView`, which
/// WebKit asks before the keychain on macOS 14 and earlier.
unsafe extern "C-unwind" fn web_crypto_master_key_for_web_view(
    _this: *mut AnyObject,
    _cmd: Sel,
    _webview: *mut AnyObject,
) -> *mut NSData {
    master_key_data("navigation delegate").map_or(ptr::null_mut(), Retained::autorelease_return)
}

/// Teaches wry's navigation delegate class to answer
/// `_webCryptoMasterKeyForWebView:`. wry owns that class, so the method is
/// added at run time, once; WebKit reads which private methods a delegate has
/// when it is set, so the webview gets its delegate again.
pub fn add_legacy_key_method(webview: &WKWebView) {
    let Some(delegate) = (unsafe { webview.navigationDelegate() }) else {
        log(
            "warning",
            "The webview has no navigation delegate; keychain fallback",
        );
        return;
    };
    let object: &AnyObject = delegate.as_ref();
    let class: &AnyClass = object.class();
    let selector = sel!(_webCryptoMasterKeyForWebView:);
    if !class.responds_to(selector) {
        let imp: Imp = unsafe {
            std::mem::transmute::<
                unsafe extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject) -> *mut NSData,
                Imp,
            >(web_crypto_master_key_for_web_view)
        };
        let added = unsafe {
            class_addMethod(
                ptr::from_ref(class).cast_mut(),
                selector,
                imp,
                c"@@:@".as_ptr(),
            )
        };
        if !added.as_bool() {
            log(
                "error",
                &format!(
                    "Couldn't add the key method to {}",
                    class.name().to_string_lossy()
                ),
            );
            return;
        }
        log(
            "info",
            &format!("Added the key method to {}", class.name().to_string_lossy()),
        );
    }
    unsafe { webview.setNavigationDelegate(Some(&delegate)) };
}
