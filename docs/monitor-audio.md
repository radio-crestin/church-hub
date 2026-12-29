# Listen: a mix from the console, on a phone or a computer

Church Hub streams a mix from the console (Main L/R or a bus) live to phones and computers on its network, so a
musician can hear their in-ear mix in headphones, or someone at the back can hear what the stream gets. Open this when
you work on any part of it: putting a mix on USB, the stream, the listener's playback, or the page.

## In short

- The console sends the mix to the computer over its USB sends; the audio process (`church-hub-audio`,
  [audio-process.md](audio-process.md)) taps those inputs.
- The audio process encodes each mix **once** as Opus (10 ms frames) on a worker thread, never the audio thread. The
  server relays each packet as a binary WebSocket message to every listener of that mix. It runs only while someone
  listens: the first listener starts the encoder, the last one leaving stops it.
- The browser decodes with `opus-decoder` (libopus in WebAssembly) and plays through a jitter buffer that starts at
  60 ms and grows only when it runs dry.
- It plays at every address Church Hub is opened by. Browsers give a page an AudioWorklet only when it is secure (https,
  localhost, the apps); on another device at the computer's `http://192.168.…` address the same jitter buffer plays from
  the page's own thread, with about 90 ms more delay.

## Using it

1. **Open it.** Mixer › **Listen** (over the faders; the headphones in the top bar on a phone). It opens over the faders, as
   a sheet on a phone, and closing it stops the sound. The hall is first, then the stream, then each monitor by its name. `/mixing/monitor` opens it on any device signed in
   to Church Hub (it needs `mixing.view`).
2. **The mixer.** With none chosen, the page looks for one: the only one that answers is connected by itself, several
   are picked there, and none gives a button to where a mixer is added. It never picks the practice mixer, and someone
   without `mixing.setup` is told whom to ask. With several saved, **Change** picks another. When the chosen one doesn't
   answer, it looks for others too, but connects one only on a tap: the mixer is the same for everyone. Changing or
   disconnecting the mixer ends what plays, and says so; it isn't connected back by itself.
3. **Put a mix on USB.** A mix not on USB says "Not set up yet" and has **Set up**: it shows what changes on the console and changes nothing
   before **Apply**. **Release** puts the console back exactly. A mix already on a USB send (a host FX send, or the
   console's own routing) is used as it is. Routing needs `mixing.control`; Apply and Release are one change each in
   Changes, undoable like any other.
4. **Listen.** **Listen** on a mix plays it on this device. The bar at the top shows the level (green, amber in the top
   6 dB, a red clip light held until tapped), the volume, and the delay and dropouts of the jitter buffer. The phone's
   screen stays on while it plays. **The mixer's headphones** plays the console's solo loop, when one is set in Settings ›
   Mixing › Devices, on the mixer's page. While a channel is soloed there, the window says which, with Stop.
5. **Church Hub's virtual mixer** is there too, with a console or without one, called **Stream** while OBS plays it: the
   whole mix, and folded under it one group, effect or input alone. It is heard while the mixer is on, whether or not its sound goes anywhere, and plays on when the
   console is changed or disconnected. One input is heard before its fader and mute, off the air too, so it needs
   `mixing.control`.

The computer whose sound card carries the console's USB is found by itself (the first card that looks like a
Behringer/Midas interface; the practice mixer's own card while it is connected).

**When nothing is heard**, the page says why and what to do: the browser or phone holds the sound back (a second after
the tap, with a button to bring it), the mix has been silent for 5 s, the mixer's USB doesn't reach the computer, the
sound card won't open (another program may hold it), or the mix is on a USB channel the computer's card doesn't have. A
muted browser tab can't be told from here, so the page says to check it.

## The stream

| | |
| --- | --- |
| Codec | Opus, 48 kHz, 10 ms frames (480 samples), `APPLICATION_AUDIO`, `SIGNAL_MUSIC`, complexity 8 |
| Bitrate | 160 kbps stereo, 96 kbps mono (16-256 kbps accepted by `monitor.start`) |
| Socket | `GET /api/mixing/monitor/stream?mix=main\|solo\|broadcast\|bus-N` (WebSocket; `broadcast` is the virtual mixer that plays, while it runs, and `broadcast:<group\|fx\|channel>:<name>` one part of it): first a JSON `start {mixKey, label, sampleRate, channels, frame}`, then one binary Opus packet per 10 ms; a JSON `error {message}` before it closes on a failure |
| Back-pressure | a listener more than 64 KB behind is skipped until it catches up, so one slow phone never holds up the others |
| Jitter buffer | 2 s ring; target 60 ms (105 ms on a page that isn't secure), +20 ms per dropout up to 300 ms; when it fills past twice the target + 40 ms it skips back to the target |

Status is `GET /api/mixing/monitor` (the mixes, where each is on USB, the solo loop and who listens); the routing is the
MCP tools `monitor_routing_plan`, `monitor_routing_apply`, `monitor_routing_release` and `monitor_routing_status`, and
their REST twins at `/api/mixing/tools/{name}`. All are in the OpenAPI spec.

## Checking what a listener hears

When a listener hears something the console didn't send, compare recordings instead of guessing:

1. Start Church Hub with `CHURCH_HUB_MONITOR_RECORD=<folder>`. Each monitor the audio process runs writes what its
   encoder was fed to `<folder>/monitor-<id>-input.wav` (24-bit, 48 kHz). It is for debugging only: nothing limits
   the files' size (about 8 MB a minute per stereo monitor, for as long as someone listens), so never leave it set
   on a church's computer.
2. Record what the listener plays, at 48 kHz: on a computer, record its output (a loopback device, or
   `ffmpeg -f pulse -i <sink>.monitor -ar 48000 played.wav` on Linux); on a phone, a screen recording with its
   sound, its audio taken out with `ffmpeg -i rec.mp4 -vn -ar 48000 played.wav`.
3. Compare: `uv run --with numpy python3 scripts/monitor-compare.py <folder>/monitor-<id>-input.wav played.wav`. It
   lines the two up, prints how closely they match per 5 ms (about 20-30 dB is Opus alone on music) and lists every
   dropout, click and skip with its time.

## Where the code lives

| Part | Where |
| --- | --- |
| Encoding: tap, packetizer, Opus encoder (`monitor.*`) | `app/tauri/crates/church-hub-audio/src/modules/monitor/` |
| Putting a mix on USB, and the console back (the tools above) | `app/apps/server/src/service/mixing/monitor/plan/` (planning, on CH-295's plan builder in `hostfx/plan/`), `monitor/routing/` (apply, release, status), `monitor/store/` (table `mixing_monitor_routings`: what each routing needs and overwrote); tools in `service/mixing/tools/monitor/` |
| The stream hub: one encoder per mix, listeners, relay | `app/apps/server/src/service/mixing/monitor/stream/`; routes in `app/apps/server/src/routes/mixing-monitor.ts`; the socket in `websocket/index.ts` |
| The page and the player | `app/apps/client/src/features/mixing/monitor/` (`player/JitterBuffer.ts`, played by `openWorkletOutput.ts` or, on a page that isn't secure, `openPageOutput.ts`); route `src/routes/mixing/monitor.tsx` |
| The sound card | `app/apps/server/src/service/mixing/listen/loopAudioDevice.ts` |

## Tests

| What | Where | Run (in `app/apps/client`) |
| --- | --- | --- |
| Routing a mix on USB and back: X Air and X32, a mix already on USB, Main and buses | `e2e/mixing-monitor-routing.api.spec.ts` | `CI=1 TEST_PORT=<port> bunx playwright test mixing-monitor-routing` |
| The stream: the start message, real Opus packets, two listeners sharing one encoder, it stops with the last one, a mix not on USB refused | `e2e/mixing-monitor-audio.api.spec.ts` | `CI=1 TEST_PORT=<port> bunx playwright test mixing-monitor-audio.api` |
| The page: route, listen (decoded and played), stop, release; 44 px targets on a phone; the Opus credit | `e2e/mixing-monitor-audio.spec.ts` | `CI=1 TEST_PORT=<port> bunx playwright test mixing-monitor-audio.spec` |
| Heard in a browser (what reaches the speakers is measured) at the network address and on the computer, joined again after leaving; sound held back; a silent mix | `e2e/mixing-monitor-browser.spec.ts` | `CI=1 TEST_PORT=<port> bunx playwright test mixing-monitor-browser` |
| Heard over the internet, through the web app's connection to the computer | `e2e/pc-over-webrtc.spec.ts` | `CI=1 TEST_PORT=<port> bunx playwright test pc-over-webrtc` |
| The mixer found, picked, changed or missing | `e2e/mixing-monitor-mixer.spec.ts` | `CI=1 TEST_PORT=<port> bunx playwright test mixing-monitor-mixer` |
| Encoder, packetizer, the module on the null device, the input recording | `app/tauri/crates/church-hub-audio/src/modules/monitor/` | `cargo test -p church-hub-audio` (in `app/tauri/crates`) |
