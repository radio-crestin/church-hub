/**
 * The script every page gets first, which defines `window.churchHub`:
 *   churchHub.data             the page's data (also window.DATA), updated by the 'data' event
 *   churchHub.read(path)       a Promise of the JSON of a GET under /api/mixing/ ('state', 'levels'…), done by the app
 *   churchHub.on(name, fn)     'data', 'levels', 'state', 'changes', 'theme'; replays the last value; returns the unsubscribe
 *   churchHub.useLive(name, initial)  the same as a hook, in JSX pages
 *   churchHub.showError(error) the error box, also shown for uncaught errors
 * The page talks to the app (its parent) only by postMessage, and listens to
 * nothing else:
 *   page → app  { type: 'church-hub-page', action: 'read', id, path } · 'error' { message } · 'ready'
 *   app → page  { type: 'church-hub-host', action: 'read-result', id, data?, error? } · 'event' { name, value }
 * It reads the page's data from the JSON script #church-hub-data.
 */
export const PAGE_BRIDGE = `(function () {
  var host = window.parent;
  var listeners = {}, last = {}, pending = {}, nextId = 1;
  function post(message) {
    message.type = 'church-hub-page';
    if (host !== window) host.postMessage(message, '*');
  }
  function text(error) { return String(error && error.stack || error); }
  function report(error) { post({ action: 'error', message: text(error).slice(0, 2000) }); }
  function showError(error) {
    var box = document.createElement('pre');
    box.setAttribute('role', 'alert');
    box.style.cssText = 'margin:0 0 12px;padding:12px;border:1px solid var(--ch-line-strong,#ccc);border-radius:8px;background:var(--ch-field,#f1f1f1);color:var(--ch-fg,#111);white-space:pre-wrap;font:12px/1.5 ui-monospace,monospace';
    box.textContent = 'This page failed: ' + text(error);
    (document.body || document.documentElement).prepend(box);
    report(error);
  }
  window.addEventListener('error', function (e) { showError(e.error || e.message); });
  window.addEventListener('unhandledrejection', function (e) { showError(e.reason); });
  function emit(name, value) {
    last[name] = value;
    (listeners[name] || []).slice().forEach(function (fn) {
      try { fn(value); } catch (error) { showError(error); }
    });
  }
  window.addEventListener('message', function (event) {
    if (event.source !== host) return;
    var m = event.data;
    if (!m || m.type !== 'church-hub-host') return;
    if (m.action === 'read-result') {
      var waiting = pending[m.id];
      if (!waiting) return;
      delete pending[m.id];
      if (m.error) waiting.reject(new Error(m.error)); else waiting.resolve(m.data);
    } else if (m.action === 'event' && typeof m.name === 'string') {
      if (m.name === 'theme') {
        if (m.value === 'dark' || m.value === 'light') document.documentElement.setAttribute('data-theme', m.value);
        else document.documentElement.removeAttribute('data-theme');
      }
      if (m.name === 'data') { hub.data = m.value; window.DATA = m.value; }
      emit(m.name, m.value);
    }
  });
  var hub = {
    data: JSON.parse(document.getElementById('church-hub-data').textContent),
    read: function (path) {
      var rest = String(path).replace(/^\\/?(api\\/mixing\\/)?/, '');
      if (/\\.\\.|:\\/\\//.test(rest)) return Promise.reject(new Error('churchHub.read reads only under /api/mixing/: ' + path));
      var id = nextId++;
      return new Promise(function (resolve, reject) {
        pending[id] = { resolve: resolve, reject: reject };
        post({ action: 'read', id: id, path: '/api/mixing/' + rest });
      });
    },
    on: function (name, fn) {
      (listeners[name] = listeners[name] || []).push(fn);
      if (name in last) fn(last[name]);
      return function () {
        listeners[name] = (listeners[name] || []).filter(function (f) { return f !== fn; });
      };
    },
    useLive: function (name, initial) {
      var R = window.React;
      if (!R || !R.useState) throw new Error('churchHub.useLive is a hook for JSX pages: use churchHub.on here');
      var state = R.useState(name in last ? last[name] : initial);
      R.useEffect(function () { return hub.on(name, state[1]); }, [name]);
      return state[0];
    },
    showError: showError,
  };
  last.data = hub.data;
  window.churchHub = hub;
  window.DATA = hub.data;
  document.addEventListener('DOMContentLoaded', function () { post({ action: 'ready' }); });
})();`
