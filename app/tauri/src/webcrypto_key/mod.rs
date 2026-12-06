//! The WebCrypto master key, supplied by the app (macOS only).
//!
//! Sites like WhatsApp Web keep CryptoKeys in IndexedDB. WebKit wraps each one
//! with a per-app master key, which by default it keeps in the login keychain,
//! readable only by the app that created it (WebCore
//! `SerializedCryptoKeyWrapCocoa.mm`). Our builds are ad-hoc signed, so every
//! update looks like another app and macOS asks for the keychain password
//! ("WebCrypto Master Key") while the page stays grey.
//!
//! WebKit asks the app for the key before it touches the keychain: the data
//! store's delegate on macOS 15+ (`webCryptoMasterKey:`), the navigation
//! delegate on older systems (`_webCryptoMasterKeyForWebView:`). Both are
//! answered with a random key kept in the app's data folder.
mod data_store_delegate;
mod legacy_navigation_hook;
mod log;
mod master_key;
mod master_key_data;
mod supply_webcrypto_master_key;

pub use supply_webcrypto_master_key::supply_webcrypto_master_key;
