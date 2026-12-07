use std::sync::atomic::{AtomicBool, Ordering};

use objc2::rc::Retained;
use objc2_foundation::NSData;

use super::log::log;
use super::master_key::master_key;

/// The master key as WebKit takes it, logged the first time WebKit asks.
/// `None` sends WebKit back to the keychain.
pub fn master_key_data(asked_by: &str) -> Option<Retained<NSData>> {
    static ASKED: AtomicBool = AtomicBool::new(false);
    let key = master_key();
    if !ASKED.swap(true, Ordering::Relaxed) {
        let answer = if key.is_some() {
            "answered"
        } else {
            "no key, keychain fallback"
        };
        log(
            "info",
            &format!("WebKit asked the {asked_by} for the master key: {answer}"),
        );
    }
    key.map(|key| NSData::with_bytes(&key))
}
