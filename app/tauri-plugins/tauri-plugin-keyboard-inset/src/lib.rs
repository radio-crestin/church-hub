use tauri::{
  plugin::{Builder, TauriPlugin},
  Runtime,
};

#[cfg(target_os = "android")]
const PLUGIN_IDENTIFIER: &str = "ro.radiocrestin.churchhub.keyboardinset";

/// Ends the Android app above the on-screen keyboard. The app draws edge to
/// edge, where Android no longer resizes a window for its keyboard: it only
/// covers the page, field and all, and the page is never told. iOS tells the
/// page itself (the client's followKeyboard).
pub fn init<R: Runtime>() -> TauriPlugin<R> {
  Builder::new("keyboard-inset")
    .setup(|_app, _api| {
      #[cfg(target_os = "android")]
      _api.register_android_plugin(PLUGIN_IDENTIFIER, "KeyboardInsetPlugin")?;
      Ok(())
    })
    .build()
}
