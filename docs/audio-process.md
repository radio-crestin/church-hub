# The audio process

`church-hub-audio` (`app/tauri/crates/church-hub-audio`) is the one program that opens sound cards. Recordings, the
monitor mixes, the effects and the measurements all ask it for audio; none of them opens a device itself. It is a Rust
binary shipped next to the sidecar as a Tauri `externalBin`, and the sidecar (`app/apps/server/src/service/mixing/audio/`)
starts it on first use and talks to it over stdin and stdout.

```
 server (Bun sidecar)                         church-hub-audio
 ─────────────────────                        ─────────────────────────────────────────
 audioRequest('devices.list') ── stdin ──▶    request loop ─▶ module "devices"
                              ◀─ stdout ──    {"id":1,"result":{...}}
 onAudioEvent(listener)       ◀─ stdout ──    {"event":"process.busy","busy":true}
 mixingLogger                 ◀─ stderr ──    [info] ...
                                              Engine: one stream per device, opened as
                                              its first node asks (in, out or both),
                                              running a graph of the modules' nodes
```

## Protocol

One JSON object per line, UTF-8, both ways, at most 1 MiB a line: a longer line, or one that isn't UTF-8, is
answered with a `bad_request` error with a null `id` and skipped (the server drops such a line from the process and
logs it).

- **Request** (server → process): `{"id": 7, "action": "devices.list", "args": {"refresh": true}}`. `id` is a number the
  server picks; `args` may be left out.
- **Reply** (process → server), exactly one per request: `{"id": 7, "result": {...}}` or
  `{"id": 7, "error": {"code": "bad_request", "message": "..."}}`. Replies come in order, except a deferred one
  (below), which comes when its work is done; the server matches them by `id`.
  - `bad_request`: the args don't fit the action (unknown fields are refused).
  - `unknown_action`: no module has that action.
  - `failed`: the action ran and failed (the device is gone, the format is refused).
  - `timeout`: a deferred action gave no answer within its own timeout.
- **Event** (process → server), no `id`: `{"event": "devices.streamLost", "deviceId": "...", "reason": "..."}`.

The server adds its own codes on `AudioProcessError`: `unavailable` (the binary is missing or the process stopped) and
`timeout` (no reply within its 30 s). Over REST, `unavailable` and `timeout` answer 503, `failed` 409, anything else
500.

## Modules

Each module owns one namespace of actions and is listed in `src/modules/mod.rs`. A module adds nodes to a device's graph
through the engine; the engine opens a device's stream with its first node and closes it with its last. Besides
`handle`, a module may take `stream_lost(device, reason)`, `tick` (the request loop's round, twice a second) and
`busy` (work it keeps going with no stream open, which keeps the process up).

| Namespace | Owner | Actions |
| --- | --- | --- |
| `process.*` | the registry | `process.hello` → `{version, pid, modules}` |
| `devices.*` | CH-292 | `devices.list {refresh?}` → `{devices}` (the null device last); `devices.streams` → the open streams, their latency and stats (`cpuLoadPeak` is the peak since the previous `devices.streams`) |
| `record.*` | CH-292 | `record.start {id, deviceId, tracks: [{input, path}], sampleRate?, bufferFrames?, append?, levelsMs?}` → `{sampleRate, deviceName}`: each input (0-based) into its own mono 24-bit WAV, written by a thread of its own. It opens the device input-only, or joins its open stream (refused when that runs at another rate or lacks an input). `append` continues files a pause or a crash left, each cut to the shortest so the tracks stay in step. `record.pause {id, paused}` → `{frames}` (metered, not written); `record.stop {id}` → `{frames, droppedFrames}`; `record.status` → `{recordings: [{id, deviceId, tracks, sampleRate, frames, paused, droppedFrames}]}`. Events `record.levels {id, peaks, frames}` (dBFS per track, every `levelsMs`, 100 by default; `frames` written so far, pauses left out: the recording's clock), `record.ended {id, error?/reason?, frames}` (`reason: "deviceLost"`) |
| `play.*` | CH-292 | `play.start {id, deviceId, tracks: [{path, output, fileChannel?, gain?}], startFrame?, endFrame?, loop?, paused?, sampleRate?, bufferFrames?, positionMs?}` → `{sampleRate, frames, deviceName}`: WAV tracks into outputs (0-based), read ahead by a thread of its own; a `sampleRate` other than the files' is refused. `loop` is `{startFrame, endFrame}`: played round once the position reaches its end; a position past it plays to the end of the tracks, then goes round. `play.update {id, paused?, gains?, seekFrame?, loop?}` → `{positionFrame}` (`loop: null` ends it): a seek or a new loop starts a new reader on the same open stream, and the old one plays on if the new one can't start; `play.stop {id}` → `{positionFrame}`; `play.status` → `{players: [{id, deviceId, positionFrame, frames, sampleRate, paused, gains, loop, starvedFrames}]}`. Events `play.position {id, frame}` (every `positionMs`, 200 by default, 0 for none), `play.ended {id, frame, error?}` |
| `fx.*` | CH-295 | Host FX (`church-hub-hostfx`, its `commands.rs` lists the actions): `fx.configure {deviceId, bufferFrames?, sampleRate?, ortLibPath?, modelPath?}`, `fx.upsertSlot {slot}` (a chain of effects on USB channels), `fx.removeSlot {id}`, `fx.status`, `fx.setParams`, `fx.setBypass`, `fx.ping {slot, input?, output?}` (deferred, half a second), the installed plug-ins (`fx.plugins`, `fx.scanPlugins`…; those that ask a plug-in's host, `fx.pluginParams`, `fx.pluginState`…, are deferred: they run on that host's own request thread, up to 25 s); events `fx.state`, `fx.meters`, `fx.pluginState`, `fx.pluginStatus`, `fx.pluginCrashed`, `fx.scanDone`. Its processor is one node on the device's stream, only while a slot is active; it is busy while a slot waits for its device or a plug-in scan runs. Each installed plug-in runs in its own `church-hub-plugin-host` process beside the executable, killed and restarted when it stops answering its heartbeat (10 s; 60 s while its window is open) or finishing blocks (10 s); the scan's cache is in `$CHURCH_HUB_AUDIO_DATA_DIR/fx` (the server passes `<data>/mixing/audio`) |
| `listen.*` | CH-293 | `listen.start {deviceId, channels, sampleRate?}` → `{id, sampleRate}`: taps the USB channels carrying the console's solo loop; `listen.stop {id}` → what it heard (levels, bands, stereo); `listen.list` |
| `monitor.*` | CH-293 | `monitor.start {deviceId, channels, bitrate?}` → `{id, sampleRate, channels, frame}`: a mix's USB channels as 10 ms Opus packets (events `monitor.packet {id, data}`, `monitor.ended {id, reason}`), encoded on a worker thread; `monitor.stop {id}`; `monitor.list` ([monitor-audio.md](monitor-audio.md)) |
| `measure.*` | CH-294 | `measure.sweep {device, output, input, path, sampleRate?, sweep?, timeoutMs?}`: plays room-acoustics' exponential sweep on an output (1-based) while recording an input, both in one node so the recording starts on the stimulus's first frame; writes a mono WAV at `path` and answers `{path, sampleRate, frames, peakDbfs, noiseFloorDbfs, noisePeakDbfs, droppedFrames, starvedFrames, sweep}` once the decay is in (deferred; the noise read in the silence before the sweep). One sweep at a time; its node leaves the stream on the next tick. A `sweep` over 0 dBFS, longer than 60 s or under two octaves is refused. `measure.stop` → `{stopped}`: the playing sweep leaves its stream at once and its request answers `failed`; a lost stream stops it the same way |
| `acoustics.*` | CH-294 | the room-acoustics crate's maths, each on its own thread through `ctx.defer` (`timeoutMs` in the args, default 120 s): `predict`, `roomView`, `analyze`, `analyzeAudio`, `designPeq`, `eqResponse`; a bad request is `bad_request` with a message for the user |

The **null device** (`id: "null"`, 32 inputs and outputs at 48 kHz) is always listed last: it runs on a timer with
silence in and nothing out, so tests and machines with no sound card have a device. The **practice card**
(`id: "practice"`, not listed) is the same clock with a band on its inputs (drums, bass, keys, guitar, voices, room,
one part per input): the practice mixer's USB interface, so recording, playback and analysis work without hardware.
The server also opens it for Listen and Monitor audio while the practice mixer is connected (`loopAudioDevice`), so
their e2e specs hear sound without hardware.

### Slow actions

Requests run one at a time on the request loop, so an action must answer in a few milliseconds. One that takes longer
(`fx.ping`, a measurement, a plug-in scan) defers its reply: `let responder = ctx.defer(timeout)`, hand the responder to
the module's own thread, return `Ok(Value::Null)` (an `Err` is still answered at once), and later
`responder.reply(Ok(..))` from that thread. The requests after it are answered meanwhile. With no reply within
`timeout` the caller gets a `timeout` error, `responder.is_cancelled()` turns true and a late reply is dropped; a
responder dropped unanswered answers `failed`. Each request still gets exactly one reply.

## Latency

`devices.streams` gives each stream's `latency`, in frames at its rate:

- `inputFrames`: from the moment sound reaches the device's input to the callback that gets it. The host's own
  figure (cpal's capture timestamp, with the driver's and converters' latency where the host reports them), else
  the buffer size.
- `outputFrames`: from the callback to the moment its output is heard (cpal's playback timestamp), else the buffer
  size.
- `cushionFrames`: duplex only, the input held in hand before the output uses it.
- `totalFrames`: the three added up, input to output through the stream: what delay compensation lines up against.
- `reported`: whether the host gave both figures; false means they are the buffer size, an estimate (the null
  device always is).

A node's block is never longer than `audio_io::MAX_BLOCK_FRAMES` (8192): size scratch buffers by it.

## Lifecycle

- The server starts the process on the first `audioRequest` (`audioSidecarClient.ts`).
- `process.busy {busy}` says when the process starts and stops being busy: a stream is open, or a module keeps work
  going without one (`Module::busy`: a Host FX slot waiting for its device, a plug-in scan).
- When it is not busy and nothing was asked for 30 s (`CHURCH_HUB_AUDIO_IDLE_MS` changes it, for tests), the server
  closes the process's stdin; the process drops every stream and exits. One that hasn't exited 5 s later (stuck in
  a driver call) is killed. A request meanwhile waits until it has exited, then starts a new one: two processes
  never hold a device at once (an ASIO driver takes one client).
- If the server dies, its end of the pipe closes and the process exits the same way: it never outlives the sidecar.
- A stream whose device disappears or changes format is dropped and reported with `devices.streamLost`.
- When the process exits, pending requests fail with `unavailable` and the client emits `process.exited {code, busy}`.

## Logging

The process logs to stderr, audio-io's lines (through the `log` facade) with its own, as `[level] message`; the server forwards each line to the mixing logger at that level.
`CHURCH_HUB_AUDIO_LOG` sets the level (`error`, `warning`, `info`, `verbose`, `debug`, `trace`; default `info`); with `DEBUG=true` or
`MIXING_DEBUG=true`, the server starts it at `debug`.

## Build and bundle

- `bun run build:audio` in `app/apps/server` builds it into `app/tauri/bin/church-hub-audio-<triple>[.exe]`, where the
  server finds it in development and e2e, and Host FX's plug-in host next to it as
  `church-hub-plugin-host-<triple>[.exe]`. The fx module looks for the plug-in host beside its own executable, named
  as it is (`church-hub-audio-<triple>` → `church-hub-plugin-host-<triple>`, the bundle's `church-hub-audio` →
  `church-hub-plugin-host`). `bun install` runs it with `--if-cargo` (a machine without Rust, or whose build
  fails, gets a warning), and the e2e global setup runs it before every suite.
- `compile.ts` builds it with `--release` for the target it compiles the sidecar for; `tauri.conf.json` ships it as
  `externalBin`, next to the sidecar, where `getAudioProcessPath` looks in the bundle; `church-hub-plugin-host` ships
  beside it the same way.
- The crates have their own workspace and lockfile (`app/tauri/crates`): cpal 0.18 there, while the Tauri shell keeps
  rodio's cpal.
- Windows: with `CPAL_ASIO_DIR` pointing at Steinberg's ASIO SDK (fetched at build time, never committed), the build
  adds the ASIO host.
- macOS: the binary is signed with `app/tauri/entitlements/audio.plist`, which grants only audio input; the plug-in
  host with `plugin-host.plist` (library validation off, for the user's plug-ins), kept out of the audio process. The
  app's `Info.plist` gives the microphone prompt's reason.
- `bun run smoke:sidecar` checks that the compiled sidecar finds it next to itself and lists the sound cards, and that
  it finds the plug-in host next to itself.
- **libopus** (BSD 3-clause) is compiled in through `unsafe-libopus` 0.2, libopus 1.3.1 transpiled to Rust (no C
  toolchain or cmake needed, on every target). It only **encodes** audio this computer captured (`monitor.*`): it lacks
  the decoder fixes of libopus 1.4 and 1.5, so it never decodes anything from the network or a phone. Its notice is
  shown word for word in Settings › About › Credits (`app/apps/client/src/features/app-update/opusLicense.ts`), as its
  licence asks of a binary; keep both in step if the crate changes. The Monitor audio page decodes with `opus-decoder`
  (MIT, libopus in WebAssembly), credited beside it.

## Debugging by hand

```sh
app/tauri/bin/church-hub-audio-<triple> --version
app/tauri/bin/church-hub-audio-<triple> --list-devices
printf '%s\n' '{"id":1,"action":"process.hello"}' '{"id":2,"action":"devices.list"}' | app/tauri/bin/church-hub-audio-<triple>
```
