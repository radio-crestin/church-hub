import { LOOP_GUARD } from './protectLoops'

/** How long one task of the frame may loop before its guard stops it. */
const LOOP_BUDGET_MS = 500

/**
 * The script an agent-made component's frame runs first, which defines
 * `window.churchHub` (smaller than a page's: no reads, nothing live):
 *   churchHub.data           the component's data (also its `data` prop)
 *   churchHub.answer(value)  answers the question (text, or JSON of anything else; at most 1000 characters)
 * It talks to the app (its parent) only by postMessage:
 *   frame → app  { type: 'church-hub-ui', action: 'ready' } · 'answer' { value } · 'size' { height } · 'error' { message }
 *   app → frame  { type: 'church-hub-host', action: 'theme', value: 'light' | 'dark' }
 * Its height is sent when the content resizes (a ResizeObserver, no timers).
 * Every loop of the component calls __churchHubLoop() (protectLoops.ts): once
 * one task has looped LOOP_BUDGET_MS, it fails the frame ('timeout') and
 * throws, so a loop that never ends can't freeze the app it shares a thread
 * with. A zero timeout set by the first loop of a task ends that task's count.
 */
export const UI_BRIDGE = `(function () {
  var host = window.parent;
  var loopStart = 0, stopped = false;
  function post(message) {
    message.type = 'church-hub-ui';
    if (host !== window) host.postMessage(message, '*');
  }
  function fail(error) {
    if (stopped) return;
    post({ action: 'error', message: String(error && error.stack || error).slice(0, 2000) });
  }
  window.${LOOP_GUARD} = function () {
    var now = performance.now();
    if (!loopStart) {
      loopStart = now;
      setTimeout(function () { loopStart = 0; }, 0);
    } else if (now - loopStart > ${LOOP_BUDGET_MS}) {
      if (!stopped) { stopped = true; post({ action: 'error', message: 'timeout' }); }
      throw new Error('This component looped for more than ${LOOP_BUDGET_MS} ms and was stopped.');
    }
  };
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
