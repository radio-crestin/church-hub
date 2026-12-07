use std::ptr;

use block2::Block;
use objc2::rc::Retained;
use objc2::runtime::{AnyObject, NSObject, NSObjectProtocol};
use objc2::{define_class, msg_send, sel, AllocAnyThread};
use objc2_foundation::NSData;
use objc2_web_kit::WKWebView;

use super::log::log;
use super::master_key_data::master_key_data;

define_class!(
    /// Implements the one `_WKWebsiteDataStoreDelegate` method the app needs.
    #[unsafe(super(NSObject))]
    #[name = "ChurchHubWebCryptoKeyDelegate"]
    struct WebCryptoKeyDelegate;

    unsafe impl NSObjectProtocol for WebCryptoKeyDelegate {}

    impl WebCryptoKeyDelegate {
        /// `- (void)webCryptoMasterKey:(void (^)(NSData *))completionHandler`
        /// (macOS 15+). A nil key sends WebKit back to the keychain.
        #[unsafe(method(webCryptoMasterKey:))]
        fn web_crypto_master_key(&self, completion: &Block<dyn Fn(*mut NSData)>) {
            let key = master_key_data("data store delegate");
            let key_ptr = key.as_deref().map_or(ptr::null_mut(), |key| ptr::from_ref(key).cast_mut());
            completion.call((key_ptr,));
        }
    }
);

impl WebCryptoKeyDelegate {
    fn new() -> Retained<Self> {
        unsafe { msg_send![Self::alloc(), init] }
    }
}

thread_local! {
    /// The data store holds its delegate weakly; this keeps it alive. WebKit
    /// is driven from the main thread, so one per main thread is one per app.
    static DELEGATE: Retained<WebCryptoKeyDelegate> = WebCryptoKeyDelegate::new();
}

/// Makes the webview's data store ask the app for the master key. Every page
/// shares the default store, so the first call installs it for all of them.
pub fn attach_data_store_delegate(webview: &WKWebView) {
    let store = unsafe { webview.configuration().websiteDataStore() };
    if !store.respondsToSelector(sel!(_delegate)) || !store.respondsToSelector(sel!(set_delegate:))
    {
        log(
            "warning",
            "This WebKit has no data store delegate; keychain fallback",
        );
        return;
    }
    DELEGATE.with(|delegate| {
        let ours = Retained::as_ptr(delegate).cast::<AnyObject>();
        let current: Option<Retained<AnyObject>> = unsafe { msg_send![&store, _delegate] };
        match current {
            Some(current) if Retained::as_ptr(&current) == ours => {}
            Some(_) => log(
                "warning",
                "The data store already has another delegate; left as is",
            ),
            None => {
                let _: () = unsafe { msg_send![&store, set_delegate: &**delegate] };
                log("info", "Installed the data store delegate");
            }
        }
    });
}
