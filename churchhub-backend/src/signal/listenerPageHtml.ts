import { toScriptLiteral } from '../utils/toScriptLiteral'
import { DEFAULT_STUN_URLS } from './iceServers'

/**
 * The standalone listener page (/listen/<room>): a listener joins the
 * room's live translation over WebRTC. Its one script runs by `nonce`
 * (listenerPagePolicy).
 */
export function listenerPageHtml(
  secret: string,
  baseUrl: string,
  nonce: string
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Live Translation Listener</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#0f172a;color:#e2e8f0;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:1rem}
.card{background:#1e293b;border-radius:16px;padding:2rem;max-width:420px;width:100%;text-align:center;box-shadow:0 4px 24px rgba(0,0,0,.4)}
h1{font-size:1.25rem;margin-bottom:.5rem}
.status{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:20px;font-size:.8rem;font-weight:600;margin:1rem 0}
.status.idle{background:#334155;color:#94a3b8}
.status.waiting{background:#1e3a5f;color:#60a5fa}
.status.connecting{background:#1e3a5f;color:#60a5fa}
.status.connected{background:#14532d;color:#4ade80}
.status.error{background:#7f1d1d;color:#f87171}
.dot{width:8px;height:8px;border-radius:50%;animation:pulse 1.5s infinite}
.idle .dot{background:#94a3b8;animation:none}
.waiting .dot{background:#60a5fa}
.connecting .dot{background:#60a5fa}
.connected .dot{background:#4ade80}
.error .dot{background:#f87171;animation:none}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.3}}
.volume{margin:1rem auto;width:200px;height:6px;background:#334155;border-radius:3px;overflow:hidden}
.volume-bar{height:100%;background:#4ade80;width:0%;transition:width 50ms}
p.info{font-size:.75rem;color:#64748b;margin-top:1rem;min-height:1.2em}
.join-btn{margin-top:1rem;padding:14px 32px;background:#2563eb;color:#fff;border:none;border-radius:10px;font-size:1rem;font-weight:600;cursor:pointer;transition:background .2s;width:100%}
.join-btn:hover:not(:disabled){background:#1d4ed8}
.join-btn:active:not(:disabled){background:#1e40af}
.join-btn:disabled{background:#334155;color:#64748b;cursor:not-allowed}
.lang-section{margin:1rem 0;text-align:left}
.lang-label{display:block;font-size:.75rem;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:.05em;margin-bottom:.5rem}
.lang-list{display:flex;flex-direction:column;gap:.5rem}
.lang-option{display:flex;align-items:center;gap:.75rem;padding:.75rem 1rem;background:#334155;border:2px solid transparent;border-radius:10px;cursor:pointer;transition:all .15s;color:#e2e8f0;font-size:.9rem;font-weight:500;text-align:left}
.lang-option:hover{background:#3f4f6b}
.lang-option.selected{background:#1e3a5f;border-color:#3b82f6;color:#bfdbfe}
.lang-option .code{font-size:.7rem;font-weight:700;background:#1e293b;padding:2px 6px;border-radius:4px;letter-spacing:.05em}
.empty-langs{color:#64748b;font-size:.85rem;padding:1rem;text-align:center;background:#0f172a;border-radius:8px}
.mode-toggle{display:flex;gap:.4rem;margin-top:.75rem;background:#0f172a;border-radius:10px;padding:.25rem}
.mode-btn{flex:1;background:transparent;border:none;color:#94a3b8;padding:.55rem .5rem;border-radius:8px;cursor:pointer;font-weight:600;font-size:.8rem;transition:background .15s,color .15s;display:flex;align-items:center;justify-content:center;gap:.4rem}
.mode-btn:hover{color:#e2e8f0}
.mode-btn.active{background:#1e3a5f;color:#bfdbfe}
.mode-btn .icon{font-size:1rem;line-height:1}
.transcript{margin-top:1.25rem;text-align:left;background:#0f172a;border:1px solid #1e293b;border-radius:12px;padding:1.25rem 1.25rem;color:#f1f5f9;display:flex;flex-direction:column;gap:.6rem;overflow:hidden;position:relative}
.transcript-empty{color:#64748b;font-style:italic;font-size:.85rem;text-align:center;padding:1.5rem 0}
/* Fixed 2-line box: word-wraps to a second visual line, hides overflow.
   When the text exceeds 2 lines we clear and start over from JS. */
.transcript-line{font-size:1.45rem;line-height:1.35;font-weight:600;color:#f8fafc;word-break:break-word;opacity:0;transform:translateY(6px);transition:opacity .25s ease,transform .25s ease;height:calc(2 * 1.35em);overflow:hidden}
.transcript-line.visible{opacity:1;transform:translateY(0)}
@media (max-width:480px){.transcript-line{font-size:1.2rem}}
.hidden{display:none}
</style>
</head>
<body>
<div class="card">
<h1>Live Translation</h1>
<div id="status" class="status idle"><span class="dot"></span><span id="statusText">Tap Join to start listening</span></div>
<button id="joinBtn" class="join-btn">Join</button>
<div id="langSection" class="lang-section hidden">
  <span class="lang-label">Select your language</span>
  <div id="langList" class="lang-list"></div>
  <div id="emptyLangs" class="empty-langs hidden">Waiting for the host to publish available languages…</div>
  <div id="modeToggle" class="mode-toggle hidden">
    <button id="modeAudioText" type="button" class="mode-btn active"><span class="icon">🔊</span><span>Audio + text</span></button>
    <button id="modeTextOnly" type="button" class="mode-btn"><span class="icon">📝</span><span>Text only</span></button>
  </div>
</div>
<div id="volumeWrap" class="volume hidden"><div id="volumeBar" class="volume-bar"></div></div>
<div id="transcript" class="transcript hidden">
  <div id="transcriptEmpty" class="transcript-empty">Translated text will appear here…</div>
</div>
<p id="info" class="info hidden"></p>
</div>
<script nonce="${nonce}">
(function(){
  var SECRET = ${toScriptLiteral(secret)};
  var BASE = ${toScriptLiteral(baseUrl)};
  // Used when the relay can't say which ICE servers to use (iceServers()).
  var ICE_SERVERS = [{ urls: ${toScriptLiteral(DEFAULT_STUN_URLS)} }];
  var statusEl = document.getElementById('status');
  var statusText = document.getElementById('statusText');
  var volumeBar = document.getElementById('volumeBar');
  var volumeWrap = document.getElementById('volumeWrap');
  var joinBtn = document.getElementById('joinBtn');
  var infoEl = document.getElementById('info');
  var langSection = document.getElementById('langSection');
  var langList = document.getElementById('langList');
  var emptyLangs = document.getElementById('emptyLangs');
  var transcriptEl = document.getElementById('transcript');
  var transcriptEmpty = document.getElementById('transcriptEmpty');
  var modeToggle = document.getElementById('modeToggle');
  var modeAudioTextBtn = document.getElementById('modeAudioText');
  var modeTextOnlyBtn = document.getElementById('modeTextOnly');

  var audioCtx = null;
  var audioFrames = 0;
  var nextPlayTime = 0;
  var currentDc = null;
  var selectedTargetId = null;
  var availableLanguages = [];
  var lastConnectedAt = 0;
  var currentStatus = 'idle';
  // Reload the page if we've been disconnected for this long — a hard refresh
  // recovers from any stuck state and re-runs the WebRTC handshake cleanly.
  var DISCONNECT_RELOAD_MS = 45000;
  // Listener-side modality preference: persisted across reloads.
  var PREF_KEY = 'churchhub-listener-mode';
  var listenerMode = (function() {
    try {
      var v = localStorage.getItem(PREF_KEY);
      return v === 'text_only' ? 'text_only' : 'audio_text';
    } catch(_) { return 'audio_text'; }
  })();

  // Fill-then-clear model:
  //  - every incoming delta is appended to the current line
  //  - when the line exceeds 2 visual lines (CSS height clip), we wipe it
  //    and restart with the latest delta
  //  - long idle pause also clears, so stale text doesn't linger
  var IDLE_CLEAR_MS = 4000;
  var currentLineEl = null;
  var idleTimer = null;

  function ensureLine() {
    if (currentLineEl) return currentLineEl;
    var line = document.createElement('div');
    line.className = 'transcript-line';
    transcriptEl.appendChild(line);
    currentLineEl = line;
    requestAnimationFrame(function() {
      line.classList.add('visible');
    });
    return line;
  }

  function appendTranscriptLine(text) {
    if (!text) return;
    if (transcriptEmpty && transcriptEmpty.parentNode) {
      transcriptEmpty.parentNode.removeChild(transcriptEmpty);
      transcriptEmpty = null;
    }
    var line = ensureLine();
    line.textContent += text;

    // If we just overflowed the 2-line cap, start a fresh page with what
    // doesn't fit. Use scrollHeight > clientHeight + a px tolerance.
    if (line.scrollHeight > line.clientHeight + 2) {
      transcriptEl.removeChild(line);
      currentLineEl = null;
      var fresh = ensureLine();
      fresh.textContent = text;
    }

    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(function() {
      if (currentLineEl) {
        transcriptEl.removeChild(currentLineEl);
        currentLineEl = null;
      }
      idleTimer = null;
    }, IDLE_CLEAR_MS);
  }

  function clearTranscript() {
    while (transcriptEl.firstChild) transcriptEl.removeChild(transcriptEl.firstChild);
    currentLineEl = null;
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    transcriptEmpty = document.createElement('div');
    transcriptEmpty.id = 'transcriptEmpty';
    transcriptEmpty.className = 'transcript-empty';
    transcriptEmpty.textContent = 'Translated text will appear here…';
    transcriptEl.appendChild(transcriptEmpty);
  }

  var LANG_NAMES = {
    ro: 'Română',
    en: 'English',
    de: 'Deutsch',
    fr: 'Français',
    es: 'Español',
    it: 'Italiano',
    hu: 'Magyar',
    pt: 'Português',
    ru: 'Русский',
    uk: 'Українська',
    pl: 'Polski',
    nl: 'Nederlands',
    ar: 'العربية',
    zh: '中文',
    ja: '日本語',
    ko: '한국어'
  };

  function langName(code) {
    return LANG_NAMES[code] || String(code || '').toUpperCase();
  }

  function renderLanguages() {
    while (langList.firstChild) langList.removeChild(langList.firstChild);
    if (!availableLanguages.length) {
      emptyLangs.classList.remove('hidden');
      return;
    }
    emptyLangs.classList.add('hidden');

    if (availableLanguages.length === 1 && !selectedTargetId) {
      selectedTargetId = availableLanguages[0].targetId;
      sendLanguageSelection();
    }
    if (selectedTargetId && !availableLanguages.find(function(l){return l.targetId === selectedTargetId;})) {
      selectedTargetId = null;
    }

    availableLanguages.forEach(function(lang) {
      var btn = document.createElement('button');
      btn.className = 'lang-option' + (selectedTargetId === lang.targetId ? ' selected' : '');
      btn.type = 'button';
      var codeSpan = document.createElement('span');
      codeSpan.className = 'code';
      codeSpan.textContent = String(lang.code || '').toUpperCase();
      var nameSpan = document.createElement('span');
      nameSpan.textContent = langName(lang.code);
      btn.appendChild(codeSpan);
      btn.appendChild(nameSpan);
      btn.addEventListener('click', function() {
        if (selectedTargetId !== lang.targetId) clearTranscript();
        selectedTargetId = lang.targetId;
        renderLanguages();
        sendLanguageSelection();
      });
      langList.appendChild(btn);
    });
  }

  function sendLanguageSelection() {
    if (!currentDc || currentDc.readyState !== 'open' || !selectedTargetId) return;
    try {
      currentDc.send(JSON.stringify({ type: 'select_language', targetId: selectedTargetId }));
      var lang = availableLanguages.find(function(l){return l.targetId === selectedTargetId;});
      infoEl.classList.remove('hidden');
      infoEl.textContent = 'Listening in ' + (lang ? langName(lang.code) : '');
    } catch(e) {}
  }

  function initAudio() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 24000 });
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
  }

  function applyListenerMode() {
    if (listenerMode === 'text_only') {
      modeAudioTextBtn.classList.remove('active');
      modeTextOnlyBtn.classList.add('active');
      volumeWrap.classList.add('hidden');
      // Silence anything pending in the audio graph
      try { if (audioCtx) audioCtx.suspend(); } catch(_) {}
    } else {
      modeTextOnlyBtn.classList.remove('active');
      modeAudioTextBtn.classList.add('active');
      volumeWrap.classList.remove('hidden');
      try { if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); } catch(_) {}
    }
    try { localStorage.setItem(PREF_KEY, listenerMode); } catch(_) {}
    sendPreferences();
  }

  modeAudioTextBtn.addEventListener('click', function() {
    if (listenerMode === 'audio_text') return;
    listenerMode = 'audio_text';
    applyListenerMode();
  });
  modeTextOnlyBtn.addEventListener('click', function() {
    if (listenerMode === 'text_only') return;
    listenerMode = 'text_only';
    applyListenerMode();
  });

  // Released PCs send base64 PCM16 in JSON.
  function playPcm(base64) {
    var raw = atob(base64);
    var bytes = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    var int16 = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
    var float32 = new Float32Array(int16.length);
    for (var i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768;
    playSamples(float32);
  }

  // IMA ADPCM frames (the PC's live-translation/imaAdpcm.ts): a 4-byte
  // header (predictor int16 LE, step index), then 2 samples a byte.
  var ADPCM_STEPS = [7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,24623,27086,29794,32767];
  var ADPCM_INDEX_STEP = [-1,-1,-1,-1,2,4,6,8];
  function playAdpcm(frame) {
    var view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
    var predictor = view.getInt16(0, true);
    var index = view.getUint8(2);
    var float32 = new Float32Array((frame.length - 4) * 2);
    for (var i = 0; i < float32.length; i++) {
      var byte = frame[4 + (i >> 1)];
      var nibble = (i & 1) ? byte >> 4 : byte & 15;
      var step = ADPCM_STEPS[index];
      var delta = step >> 3;
      if (nibble & 4) delta += step;
      if (nibble & 2) delta += step >> 1;
      if (nibble & 1) delta += step >> 2;
      predictor += (nibble & 8) ? -delta : delta;
      predictor = Math.max(-32768, Math.min(32767, predictor));
      index = Math.max(0, Math.min(88, index + ADPCM_INDEX_STEP[nibble & 7]));
      float32[i] = predictor / 32768;
    }
    playSamples(float32);
  }

  function playSamples(float32) {
    audioFrames++;
    volumeWrap.dataset.audioFrames = String(audioFrames);
    if (listenerMode === 'text_only') return;
    if (!audioCtx || audioCtx.state === 'suspended') return;
    var buffer = audioCtx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);
    var source = audioCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(audioCtx.destination);

    var now = audioCtx.currentTime;
    if (nextPlayTime < now) nextPlayTime = now;
    source.start(nextPlayTime);
    nextPlayTime += buffer.duration;

    var sum = 0;
    for (var i = 0; i < float32.length; i++) sum += float32[i] * float32[i];
    var rms = Math.sqrt(sum / float32.length);
    var level = Math.min(100, Math.max(0, (20 * Math.log10(Math.max(rms, 0.000001)) + 60) / 60 * 100));
    volumeBar.style.width = level + '%';
    setTimeout(function() { volumeBar.style.width = '0%'; }, 200);
  }

  // Tells the PC how to send: no audio at all in text-only mode, and audio
  // as ADPCM frames (a fifth of the bytes). Released PCs ignore it.
  function sendPreferences() {
    if (!currentDc || currentDc.readyState !== 'open') return;
    try {
      currentDc.send(JSON.stringify({
        type: 'preferences',
        audio: listenerMode !== 'text_only',
        audioFormats: ['ima-adpcm']
      }));
    } catch (_) {}
  }

  function setStatus(cls, text) {
    statusEl.className = 'status ' + cls;
    statusText.textContent = text;
    currentStatus = cls;
    if (cls === 'connected') lastConnectedAt = Date.now();
  }

  // Watchdog: once the user has joined, if we stay non-connected long enough
  // do a full page reload. A last resort: restart() below recovers first.
  function startReloadWatchdog() {
    setInterval(function() {
      if (currentStatus === 'connected') return;
      if (currentStatus === 'idle' || currentStatus === 'error') return;
      if (!lastConnectedAt) {
        // We've never connected yet; arm the timer relative to "now" once
        lastConnectedAt = Date.now();
        return;
      }
      if (Date.now() - lastConnectedAt > DISCONNECT_RELOAD_MS) {
        window.location.reload();
      }
    }, 5000);
  }

  joinBtn.addEventListener('click', function() {
    initAudio();
    joinBtn.classList.add('hidden');
    volumeWrap.classList.remove('hidden');
    langSection.classList.remove('hidden');
    modeToggle.classList.remove('hidden');
    transcriptEl.classList.remove('hidden');
    applyListenerMode();
    renderLanguages();
    waitForRoom();
    startReloadWatchdog();
  });

  // One connection at a time: each connect() takes the next generation, and
  // events of an older one (its late close, its timers) are ignored.
  var generation = 0;
  var currentPc = null;
  var failures = 0;
  // A connection that goes "disconnected" often comes back by itself (a
  // Wi-Fi roam, a short loss): only past this is it started over.
  var DISCONNECTED_GRACE_MS = 5000;
  // From the offer sent to the channel open; past it, start over.
  var OPEN_TIMEOUT_MS = 15000;

  function closeCurrent() {
    currentDc = null;
    if (currentPc) {
      try { currentPc.close(); } catch (_) {}
      currentPc = null;
    }
  }

  // Ends connection gen (if it is still the current one) and waits for the
  // room again, a little longer after each failure in a row (0.5 s … 8 s).
  function restart(gen) {
    if (gen !== generation) return;
    generation++;
    closeCurrent();
    var delay = Math.min(8000, 500 * Math.pow(2, failures));
    failures++;
    setStatus('waiting', 'Reconnecting...');
    setTimeout(waitForRoom, delay);
  }

  // Back online (Wi-Fi to mobile data, out of a tunnel): try again now.
  window.addEventListener('online', function() {
    if (currentStatus === 'connected' || currentStatus === 'idle' || currentStatus === 'error') return;
    failures = 0;
    if (currentPc) restart(generation);
  });

  function waitForRoom() {
    var gen = generation;
    setStatus('waiting', 'Waiting for host...');
    infoEl.classList.remove('hidden');
    infoEl.textContent = 'The host has not started the translation yet. Please wait...';

    // Fast poll: 500ms while waiting. Each /check is a tiny JSON round-trip
    // — cheap. The 3 s wait used to be the dominant delay on first connect.
    function checkRoom() {
      if (gen !== generation) return;
      fetch(BASE + '/signal/' + SECRET + '/check')
        .then(function(res) { return res.json(); })
        .then(function(data) {
          if (gen !== generation) return;
          if (data.active) iceServers().then(connect);
          else setTimeout(checkRoom, 500);
        })
        .catch(function() {
          setTimeout(checkRoom, 2000);
        });
    }
    checkRoom();
  }

  // The relay's ICE servers (with its TURN server, when it has one), kept
  // until shortly before they expire; the built-in STUN list when it doesn't
  // answer within 1.5 s.
  var iceCache = null;
  function iceServers() {
    if (iceCache && Date.now() < iceCache.until) return Promise.resolve(iceCache.servers);
    var fetched = fetch(BASE + '/signal/' + SECRET + '/ice-servers')
      .then(function(res) { return res.ok ? res.json() : null; })
      .catch(function() { return null; });
    var late = new Promise(function(resolve) { setTimeout(resolve, 1500, null); });
    return Promise.race([fetched, late]).then(function(data) {
      if (!data || !Array.isArray(data.iceServers)) return ICE_SERVERS;
      iceCache = { servers: data.iceServers, until: Date.now() + (data.ttl - 600) * 1000 };
      return data.iceServers;
    });
  }

  function connect(servers) {
    var gen = ++generation;
    setStatus('connecting', 'Connecting...');
    infoEl.textContent = 'Audio will play automatically once you pick a language.';

    var pc = new RTCPeerConnection({ iceServers: servers });
    currentPc = pc;
    var dc = pc.createDataChannel('audio');
    dc.binaryType = 'arraybuffer';
    currentDc = dc;
    var startedAt = Date.now();
    var openTimer = setTimeout(function() { restart(gen); }, OPEN_TIMEOUT_MS);
    var disconnectTimer = null;

    dc.onopen = function() {
      clearTimeout(openTimer);
      failures = 0;
      console.info('listener: connected in ' + (Date.now() - startedAt) + ' ms');
      setStatus('connected', 'Connected');
      sendPreferences();
      // Re-send the previously chosen language if we already have one
      sendLanguageSelection();
    };

    dc.onclose = function() { restart(gen); };

    dc.onmessage = function(evt) {
      if (typeof evt.data !== 'string') return playAdpcm(new Uint8Array(evt.data));
      try {
        var msg = JSON.parse(evt.data);
        if (msg.type === 'audio') playPcm(msg.data);
        else if (msg.type === 'text') appendTranscriptLine(msg.text);
        else if (msg.type === 'ping') dc.send(JSON.stringify({ type: 'pong' }));
        else if (msg.type === 'available_languages') {
          availableLanguages = Array.isArray(msg.languages) ? msg.languages : [];
          renderLanguages();
        }
        else if (msg.type === 'secret_reset') {
          // The link was replaced: stop here, nothing to reconnect to.
          generation++;
          clearTimeout(openTimer);
          closeCurrent();
          setStatus('error', 'Link expired');
        }
      } catch(e) {}
    };

    pc.oniceconnectionstatechange = function() {
      var state = pc.iceConnectionState;
      if (state === 'failed') return restart(gen);
      if (state !== 'disconnected') return clearTimeout(disconnectTimer);
      clearTimeout(disconnectTimer);
      disconnectTimer = setTimeout(function() {
        if (pc.iceConnectionState === 'disconnected') restart(gen);
      }, DISCONNECTED_GRACE_MS);
    };

    pc.createOffer().then(function(offer) {
      return pc.setLocalDescription(offer);
    }).then(function() {
      // Bail out of ICE gathering after 1.5 s — STUN candidates land in
      // <500 ms in practice; waiting longer just stalls first audio.
      return new Promise(function(resolve) {
        if (pc.iceGatheringState === 'complete') return resolve();
        var done = false;
        var finish = function(){ if (done) return; done = true; resolve(); };
        pc.onicegatheringstatechange = function() {
          if (pc.iceGatheringState === 'complete') finish();
        };
        setTimeout(finish, 1500);
      });
    }).then(function() {
      if (gen !== generation) return;
      return fetch(BASE + '/signal/' + SECRET + '/offer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offer: pc.localDescription.sdp })
      });
    }).then(function(res) {
      if (!res || gen !== generation) return;
      if (!res.ok) throw new Error('Offer refused (' + res.status + ')');
      return res.json();
    }).then(function(data) {
      if (!data || !data.sessionId) return;
      var sessionId = data.sessionId;
      var attempts = 0;
      // 200 ms × 60 = 12 s budget for the host to come back with its answer.
      // Local app polls offers every 500 ms and ICE-gathers in <1 s, so the
      // answer usually lands within 1.5 s.
      var maxAttempts = 60;
      function pollAnswer() {
        if (gen !== generation) return;
        fetch(BASE + '/signal/' + SECRET + '/answer/' + sessionId)
          .then(function(res) { return res.json(); })
          .then(function(data) {
            if (data.answer) {
              return pc.setRemoteDescription({ type: 'answer', sdp: data.answer });
            }
            if (++attempts < maxAttempts) return setTimeout(pollAnswer, 200);
            restart(gen);
          })
          .catch(function() { restart(gen); });
      }
      pollAnswer();
    }).catch(function(err) {
      console.error(err);
      restart(gen);
    });
  }
})();
</script>
</body>
</html>`;
}
