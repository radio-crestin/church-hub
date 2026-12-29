//! What a web page on a projector must not do by itself: put a window over
//! it. The dialogs a page can open are the browser's own, above everything,
//! and only a click on the projector's computer would close them.

/// Runs in every frame before the page's own scripts. A page that asks is
/// answered as if the question had been closed.
pub const NO_DIALOGS_SCRIPT: &str = r#"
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
