import { SIGNAL_PAGE_TEXT, type SignalPageLanguage } from './signalPageText'
import { escapeHtml } from '../../pages/escapeHtml'

/**
 * The flash + beep page a phone (or any browser) opens for a camera sync
 * test, served by Church Hub's own server at /obs-sync/<token>/. It plays
 * the beeps with Web Audio and shows each flash on the frame that reaches
 * the screen when its beep reaches the speaker, both from the audio clock;
 * the app's own flash screen does the same (client features/mixing/obs).
 * `?autostart` starts it without a tap (an OBS Browser Source on a real OBS).
 */
export function signalPageHtml(language: SignalPageLanguage): string {
  const text = SIGNAL_PAGE_TEXT[language]
  const words = JSON.stringify(text).replace(/</g, '\\u003c')
  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#000000">
<meta name="robots" content="noindex">
<title>${escapeHtml(text.title)}</title>
<style>
  html, body { margin: 0; height: 100%; background: #000; color: #a3a3a3; font: 17px/1.45 Inter, -apple-system, system-ui, sans-serif; }
  [hidden] { display: none !important; }
  body.flash { background: #fff; }
  body.flash > * { visibility: hidden; }
  main { box-sizing: border-box; min-height: 100%; padding: max(24px, env(safe-area-inset-top)) 24px 24px; display: flex; flex-direction: column; justify-content: center; gap: 16px; max-width: 520px; margin: 0 auto; }
  h1 { margin: 0; font-size: 22px; color: #e5e5e5; font-weight: 600; }
  p { margin: 0; }
  button { font: inherit; font-weight: 600; font-size: 19px; min-height: 52px; padding: 14px; border-radius: 12px; border: 0; background: #e5e5e5; color: #000; }
  button:disabled { opacity: .6; }
  #count { position: fixed; inset: 0; display: grid; place-items: center; font-size: 96px; color: #525252; pointer-events: none; font-variant-numeric: tabular-nums; }
  #results { display: grid; gap: 8px; }
  .row { display: flex; justify-content: space-between; gap: 12px; color: #d4d4d4; }
  .bad { color: #fca5a5; }
</style>
</head>
<body>
<main id="intro">
  <h1>${escapeHtml(text.heading)}</h1>
  <p>${escapeHtml(text.hold)}</p>
  <p>${escapeHtml(text.volume)}</p>
  <button id="start" type="button">${escapeHtml(text.start)}</button>
  <p id="message" role="status"></p>
</main>
<main id="after" hidden>
  <h1 id="afterTitle">${escapeHtml(text.measuring)}</h1>
  <div id="results"></div>
  <p id="afterNote"></p>
</main>
<div id="count" hidden aria-live="polite"></div>
<script>
(() => {
  const T = ${words};
  const $ = (id) => document.getElementById(id);
  let ctx;
  let wakeLock;

  function beep(at, p) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const length = p.beepMs / 1000;
    osc.frequency.value = p.beepHz;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.8, at + 0.001);
    gain.gain.setValueAtTime(0.8, at + length - 0.001);
    gain.gain.linearRampToValueAtTime(0, at + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + length + 0.01);
  }

  /** The audio clock's time being heard when a frame drawn now reaches the screen. */
  function heardAt(displayAt) {
    const ts = ctx.getOutputTimestamp ? ctx.getOutputTimestamp() : null;
    if (ts && ts.performanceTime > 0) return ts.contextTime + (displayAt - ts.performanceTime) / 1000;
    return ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) + (displayAt - performance.now()) / 1000;
  }

  function play(p) {
    return new Promise((resolve) => {
      const first = ctx.currentTime + p.countdownMs / 1000;
      const starts = p.offsetsMs.map((ms) => first + ms / 1000);
      starts.forEach((at) => beep(at, p));
      const end = starts[starts.length - 1] + p.flashMs / 1000 + 0.3;
      let frameMs = 16.7;
      let last = 0;
      let switchAt = p.switchAtMs === undefined ? Infinity : first + p.switchAtMs / 1000;
      $('count').hidden = false;
      const tick = (now) => {
        if (last) frameMs = 0.9 * frameMs + 0.1 * Math.min(50, now - last);
        last = now;
        const heard = heardAt(now + frameMs);
        const lit = starts.some((at) => heard >= at && heard < at + p.flashMs / 1000);
        document.body.className = lit ? 'flash' : '';
        $('count').textContent = heard < first ? String(Math.ceil(first - heard)) : '';
        if (heard >= switchAt) { switchAt = Infinity; post('switch').catch(warn('change of sound')); }
        if (heard < end) requestAnimationFrame(tick);
        else { document.body.className = ''; $('count').hidden = true; resolve(); }
      };
      requestAnimationFrame(tick);
    });
  }

  async function post(path) {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || T.noAnswer);
    return body;
  }

  function showResults(state) {
    const rows = (state.cameras || []).map((c) => {
      const row = document.createElement('div');
      row.className = c.problem ? 'row bad' : 'row';
      const name = document.createElement('span');
      name.textContent = c.name;
      const value = document.createElement('span');
      value.textContent = c.problem ? c.problem : (c.delayMs > 0 ? '+' : '') + Math.round(c.delayMs) + ' ms';
      row.append(name, value);
      return row;
    });
    $('results').replaceChildren(...rows);
  }

  /** Reads how the test ended, once a second, only while this page waits for it. */
  async function waitForResult() {
    for (;;) {
      const state = await fetch('state').then((r) => r.json()).catch(() => null);
      if (state && state.status === 'measured') {
        $('afterTitle').textContent = T.measured;
        showResults(state);
        $('afterNote').textContent = T.measuredNote;
        return;
      }
      if (state && (state.status === 'failed' || state.status === 'cancelled')) {
        $('afterTitle').textContent = state.status === 'failed' ? T.failed : T.cancelled;
        $('afterNote').textContent = state.error || '';
        return;
      }
      if (!state) return;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  if (new URLSearchParams(location.search).has('autostart')) setTimeout(() => $('start').click(), 300);

  // Niceties (full screen, the screen kept awake): a refusal is logged and the test goes on.
  const warn = (what) => (e) => console.warn('[church-hub flash] ' + what, e);

  $('start').addEventListener('click', async () => {
    $('start').disabled = true;
    $('message').textContent = T.starting;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { warn('audio session')(e); }
      await ctx.resume();
      try { wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { warn('wake lock')(e); }
      if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(warn('full screen'));
      const { pattern } = await post('ready');
      $('intro').hidden = true;
      await play(pattern);
      $('after').hidden = false;
      await post('done');
      await waitForResult();
    } catch (err) {
      $('intro').hidden = false;
      $('after').hidden = true;
      $('start').disabled = false;
      $('message').textContent = err.message;
    } finally {
      if (wakeLock) wakeLock.release().catch(warn('wake lock release'));
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(warn('leaving full screen'));
    }
  });
})();
</script>
</body>
</html>`
}
