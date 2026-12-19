/**
 * The script an agent-made component's frame runs first, which defines
 * `window.churchHub` (smaller than a page's: no reads, nothing live):
 *   churchHub.data           the component's data (also its `data` prop)
 *   churchHub.answer(value)  answers the question (text, or JSON of anything else; at most 1000 characters)
 * It talks to the app (its parent) only by postMessage:
 *   frame → app  { type: 'church-hub-ui', action: 'ready' } · 'answer' { value } · 'size' { height } · 'error' { message }
 *   app → frame  { type: 'church-hub-host', action: 'theme', value: 'light' | 'dark' }
 * Its height is sent when the content resizes (a ResizeObserver, no timers).
 */
export const UI_BRIDGE = `(function () {
  var host = window.parent;
  function post(message) {
    message.type = 'church-hub-ui';
    if (host !== window) host.postMessage(message, '*');
  }
  function fail(error) {
    post({ action: 'error', message: String(error && error.stack || error).slice(0, 2000) });
  }
  window.addEventListener('error', function (e) { fail(e.error || e.message); });
  window.addEventListener('unhandledrejection', function (e) { fail(e.reason); });
  window.addEventListener('message', function (event) {
    if (event.source !== host) return;
    var m = event.data;
    if (!m || m.type !== 'church-hub-host' || m.action !== 'theme') return;
    document.documentElement.setAttribute('data-theme', m.value === 'dark' ? 'dark' : 'light');
  });
  var data = JSON.parse(document.getElementById('church-hub-data').textContent);
  var height = 0;
  function measure() {
    var next = Math.ceil(document.documentElement.getBoundingClientRect().height);
    if (next !== height) { height = next; post({ action: 'size', height: next }); }
  }
  window.churchHub = {
    data: data,
    answer: function (value) {
      var text = typeof value === 'string' ? value : JSON.stringify(value);
      post({ action: 'answer', value: String(text).slice(0, 1000) });
    },
    ready: function () {
      new ResizeObserver(measure).observe(document.documentElement);
      measure();
      post({ action: 'ready' });
    },
    fail: fail,
  };
})();`
