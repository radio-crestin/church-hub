//! How a web page's view is made: it goes on under the slides, saves nothing, is
//! given no permission, and never puts a window over the projector. The dialogs a
//! page can open are the browser's own, above everything, and only a click on the
//! projector's computer would close them.

use tauri::utils::config::BackgroundThrottlingPolicy;
use tauri::webview::{PermissionResponse, WebviewBuilder};
use tauri::{Url, WebviewUrl};

pub fn page_view(label: &str, url: Url) -> WebviewBuilder<tauri::Wry> {
    WebviewBuilder::new(label, WebviewUrl::External(url))
        // It goes on under the slides: a video, a page that updates itself.
        .background_throttling(BackgroundThrottlingPolicy::Disabled)
        .focused(false)
        .devtools(false)
        .disable_drag_drop_handler()
        .initialization_script_for_all_frames(NO_DIALOGS_SCRIPT)
        .on_download(|_, _| false)
        .on_permission_request(|_, _| PermissionResponse::Deny)
}

/// Runs in every frame before the page's own scripts. A page that asks is
/// answered as if the question had been closed.
const NO_DIALOGS_SCRIPT: &str = r#"
(function () {
  var put = function (name, value) {
    try { Object.defineProperty(window, name, { value: value, writable: false, configurable: false }) } catch (_) {}
  };
  put('alert', function () {});
  put('confirm', function () { return false });
  put('prompt', function () { return null });
  put('print', function () {});
  window.addEventListener('beforeunload', function (event) { event.stopImmediatePropagation() }, true);
  document.addEventListener('click', function (event) {
    var path = event.composedPath ? event.composedPath() : [event.target];
    var asksForFile = path.some(function (node) {
      return node instanceof HTMLInputElement && node.type === 'file' ||
        node instanceof HTMLLabelElement && node.control instanceof HTMLInputElement && node.control.type === 'file';
    });
    if (asksForFile) event.preventDefault();
  }, true);
  document.addEventListener('contextmenu', function (event) { event.preventDefault() }, true);
  ['showOpenFilePicker', 'showSaveFilePicker', 'showDirectoryPicker'].forEach(function (name) {
    if (name in window) put(name, function () { return Promise.reject(new DOMException('Not allowed', 'AbortError')) });
  });
})();
"#;
