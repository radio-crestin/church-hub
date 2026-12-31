# The audio process

`church-hub-audio` (`app/tauri/crates/church-hub-audio`) is the one program that opens sound cards. Recordings, the
monitor mixes, the effects, the measurements and Live Translation all ask it for audio; none of them opens a device
itself. It is a Rust
binary shipped next to the sidecar as a Tauri `externalBin`, and the sidecar (`app/apps/server/src/service/mixing/audio/`)
starts it on first use and talks to it over stdin and stdout.

```
 server (Bun sidecar)                         church-hub-audio
 ─────────────────────                        ─────────────────────────────────────────
 audioRequest('devices.list') ── stdin ──▶    request loop ─▶ module "devices"
                              ◀─ stdout ──    {"id":1,"result":{...}}
 onAudioEvent(listener)       ◀─ stdout ──    {"event":"process.busy","busy":true}
 mixingLogger                 ◀─ stderr ──    [info] ...
                                              Engine: a stream per device, opened as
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
through the engine; the engine opens a device's stream with its first node and closes it with its last. A stream opens
with the sides its first node needs, mostly the inputs alone. A node that needs a side it hasn't (a recording played
back, Host FX, a sweep) gets a stream of its own beside it, at the same rate and buffer: the one that runs goes on as
it is. Whoever needs a side joins the first stream that has it. An ASIO driver has one stream for both sides: adding the
other restarts it, so what runs pauses for a moment, and both close together. Besides `handle`, a module may take
`stream_lost(device, reason)` (one of the device's: `engine.runs` says whether its own node is gone), `tick` (the
request loop's round, twice a second) and `busy` (work it keeps going with no stream open, which keeps the process up).

| Namespace | Owner | Actions |
| --- | --- | --- |
| `process.*` | the registry | `process.hello` → `{version, pid, modules}` |
| `devices.*` | CH-292 | `devices.list {refresh?}` → `{devices}` (the null device last); `devices.streams` → the open streams, their latency and stats (`cpuLoadPeak` is the peak since the previous `devices.streams`); `devices.practice {inputs: [[[part, gain], …], …]}` → what the null device plays on each input, as a mix of the practice band's parts (0-based); `[]`: each input its own part again. `devices.watchLevels {deviceIds}` → `{}`: how loud each input of these cards is, to choose one by; it replaces the cards watched before, and none stops it. Event `devices.levels {levels: {<id>: [peak dBFS per input]}, failed: {<id>: why}}` every 100 ms while any is watched. Like `card.watch` it is a guest on each card (it joins a stream that runs, and gives its own up to whoever needs the card); a card that hangs on opening holds up nothing, one that can't be opened is tried again every 3 s, and an ASIO card nobody uses isn't opened, as that loads its driver (`failed`: `asio`) |
| `record.*` | CH-292 | `record.start {id, deviceId, tracks: [{input, path}], sampleRate?, bufferFrames?, append?, levelsMs?}` → `{sampleRate, deviceName}`: each input (0-based) into its own mono 24-bit WAV, written by a thread of its own. It opens the device input-only, or joins its open stream (refused when that runs at another rate or lacks an input). `append` continues files a pause or a crash left, each cut to the shortest so the tracks stay in step. `record.pause {id, paused}` → `{frames}` (metered, not written); `record.stop {id}` → `{frames, droppedFrames}`, once the stream is closed and every track reads to its end (within 5 s, else `timeout`), never waiting on the disk: the per-second disk sync runs on a thread of its own (audio-io `Syncer`), and the last one after the answer; `record.status` → `{recordings: [{id, deviceId, tracks, sampleRate, frames, paused, droppedFrames}]}`. Events `record.levels {id, peaks, frames}` (dBFS per track, every `levelsMs`, 100 by default; `frames` written so far, pauses left out: the recording's clock), `record.ended {id, error?/reason?, frames}` (`reason: "deviceLost"`), `record.finished {id, frames, error?}` once its files are on the disk and closed (or why not). `record.testStall {id, drainMs?, syncMs?}`, on test servers only (`CHURCH_HUB_TEST_MIXING_HOOKS=true`), stalls the writer once stopped, as a disk that doesn't answer |
| `play.*` | CH-292 | `play.start {id, deviceId, tracks: [{path, output, fileChannel?, gain?}], startFrame?, endFrame?, loop?, paused?, sampleRate?, bufferFrames?, positionMs?}` → `{sampleRate, frames, deviceName}`: WAV tracks into outputs (0-based), read ahead by a thread of its own; a `sampleRate` other than the files' is refused. `loop` is `{startFrame, endFrame}`: played round once the position reaches its end; a position past it plays to the end of the tracks, then goes round. `play.update {id, paused?, gains?, seekFrame?, loop?}` → `{positionFrame}` (`loop: null` ends it): a seek or a new loop starts a new reader on the same open stream, and the old one plays on if the new one can't start; `play.stop {id}` → `{positionFrame}`; `play.status` → `{players: [{id, deviceId, positionFrame, frames, sampleRate, paused, gains, loop, starvedFrames}]}`. Events `play.position {id, frame}` (every `positionMs`, 200 by default, 0 for none), `play.ended {id, frame, error?}` |
| `fx.*` | CH-295 | Host FX (`church-hub-hostfx`, its `commands.rs` lists the actions): `fx.configure {deviceId, bufferFrames?, sampleRate?, ortLibPath?, modelPath?}`, `fx.upsertSlot {slot}` (a chain of effects on USB channels), `fx.removeSlot {id}`, `fx.status`, `fx.setParams`, `fx.setBypass`, `fx.ping {slot, input?, output?}` (deferred, half a second), the installed plug-ins (`fx.plugins`, `fx.scanPlugins`…; those that ask a plug-in's host, `fx.pluginParams`, `fx.pluginState`…, are deferred: they run on that host's own request thread, up to 25 s); events `fx.state`, `fx.meters`, `fx.pluginState`, `fx.pluginStatus`, `fx.pluginCrashed`, `fx.scanDone`. Its processor is one node on the device's stream, only while a slot is active; it is busy while a slot waits for its device or a plug-in scan runs. Each installed plug-in runs in its own `church-hub-plugin-host` process beside the executable, killed and restarted when it stops answering its heartbeat (10 s; 60 s while its window is open) or finishing blocks (10 s); the scan's cache is in `$CHURCH_HUB_AUDIO_DATA_DIR/fx` (the server passes `<data>/mixing/audio`) |
| `listen.*` | CH-293 | `listen.start {deviceId, channels, sampleRate?}` → `{id, sampleRate}`: taps the USB channels carrying the console's solo loop; `listen.stop {id}` → what it heard (levels, bands, stereo); `listen.list` |
| `monitor.*` | CH-293 | `monitor.start {deviceId, channels, bitrate?}` → `{id, sampleRate, channels, frame}`: a mix's USB channels as 10 ms Opus packets (events `monitor.packet {id, data}`, `monitor.ended {id, reason}`), encoded on a worker thread; `monitor.start {source: "broadcast", bitrate?}` plays the broadcast mix's monitor point instead (stereo; it ends with `sourceStopped` when the mix stops). With `node: {kind: "channel"\|"group"\|"fx", index}` it plays that part of the mix alone, whatever is soloed: a group or an effects bus as it goes into the master, a channel after its inserts, before its fader and mute, panned as in the mix. Several can listen at once, each to its own part, and nothing of what goes out changes. It follows its part by name through a `broadcast.apply`, and ends with `sourceStopped` once the part is gone; a part that isn't there is `bad_request`; `monitor.stop {id}`; `monitor.list` ([monitor-audio.md](monitor-audio.md)) |
| `measure.*` | CH-294 | `measure.sweep {device, output, input, path, sampleRate?, sweep?, timeoutMs?}`: plays room-acoustics' exponential sweep on an output (1-based) while recording an input, both in one node so the recording starts on the stimulus's first frame; writes a mono WAV at `path` and answers `{path, sampleRate, frames, peakDbfs, noiseFloorDbfs, noisePeakDbfs, droppedFrames, starvedFrames, sweep}` once the decay is in (deferred; the noise read in the silence before the sweep). One sweep at a time; its node leaves the stream on the next tick. A `sweep` over 0 dBFS, longer than 60 s or under two octaves is refused. `measure.stop` → `{stopped}`: the playing sweep leaves its stream at once and its request answers `failed`; a lost stream stops it the same way |
| `acoustics.*` | CH-294 | the room-acoustics crate's maths, each on its own thread through `ctx.defer` (`timeoutMs` in the args, default 120 s): `predict`, `roomView`, `analyze`, `analyzeAudio`, `designPeq`, `eqResponse`; a bad request is `bad_request` with a message for the user. CH-313: `analyzeMix {tracks: [{path, name?}], startS?, durationS?, pairs?: [{a, b, kind: delay\|prepost}], masking?}` reads WAVs here (audio-io's reader: RF64, a recording still being written; a negative `startS` counts from the end) and runs `room_acoustics::mix`: per track peak, true peak, RMS, crest, LUFS (integrated, loudest short-term, range; ebur128), noise floor, share playing, clipping, a gate's work, third-octave bands, ringing peaks (Q, feedback risk) and build-ups; masking between tracks; `delay` (GCC-PHAT time, polarity, confidence) and `prepost` (gain, EQ, crest change, compression slope and ratio, gated share) per asked pair. At most 64 tracks, 120 s and 32 pairs. CH-327: `render {path, startS, durationS, out, format: pcm16\|float32, ops}` → `{out, frames, sampleRate}` reads a window the same way (one channel, a stereo file averaged), runs `ops` in order (`gain {db}`, `highpass`/`lowpass {hz, q?}`, `bell`/`lowshelf`/`highshelf {hz, db, q}`, `compressor {thresholdDb, ratio, attackMs, releaseMs, kneeDb?, makeupDb?}`, `gate {thresholdDb, rangeDb, attackMs, holdMs, releaseMs}`, on Host FX's filters and compressor) and writes a mono WAV at the source's rate: the simulated after of a mix change (`audio_simulate`), or with no ops a clip. At most 600 s |
| `broadcast.*` | CH-299 | The livestream's own mix ([broadcast-mix.md](broadcast-mix.md)). `broadcast.start {deviceId, config, cards?, sampleRate?, bufferFrames?, ffmpegPath?, ortLibPath?, modelPath?}` → `{sampleRate, inputs, latencyMs}`: one tap over the card's inputs joins the running stream (or opens it input-only, as a recording would; a recording's routing and timing are untouched); the mix runs on a thread of its own in 10 ms blocks (channels with trim, polarity, delay, fader, pan and up to 8 Host FX inserts; groups, FX returns and a master that always ends with a −1 dBTP true-peak limiter; lookahead lined up to the sample), the loudness (EBU R128) on another. Starting again is `apply`. `cards: [{deviceId, sampleRate?}]` are more sound cards to take inputs from: a channel's `card` says which one its `source` counts on (0, the default: the mix's own; n: the nth of `cards`; at most 8 in all), and a null `deviceId` holds the place of one that isn't there. Each is brought to the clock of the mix's own ([Several sound cards](broadcast-mix.md#several-sound-cards)). `broadcast.apply {config, cards?}` → `{latencyMs, rebuilt}`: values (strips, faders, insert parameters, presets, bypass) go to the running mix; a structural change (channels, buses, inserts, a lookahead) builds a new graph on a thread that takes over within one block (deferred, 30 s), with no gap or click in the channels that stay: the new graph first hears the last blocks, then the sound goes over from the old one to it. Without `cards` the ones it has stay; with it, those named again play on, new ones open (`start` and `apply` wait up to 0.8 s for them, then go on without) and the rest close. `broadcast.stop`. `broadcast.validate {config, cards?}` → `{}`: checks a setup by the mix's own rules without starting it (a bad one is refused with its reason). Live state, never saved: `broadcast.console {states: [{source, open}]}` (channels of card 0 following the console), `broadcast.scene {scene}`, `broadcast.profile {profile}` (null or `auto`: automatic) → the profile status, `broadcast.solo {node?, on?, exclusive?, clear?, mode?: pfl\|afl}` (the monitor point only), `broadcast.onAir {onAir: mix\|backup}` → the output status, `broadcast.meters {on}` (events `broadcast.meters` every 50 ms while on). `broadcast.status` → the running mix (health, loudness, channels, buses, inserts, content, profile, output, playback, solo) with its `cards: [{deviceId, state: running\|lost\|missing, inputs, sampleRate, ppm, latencyMs, underruns, error}]`, the mix's own first (`ppm`: how much faster than the mix's own card it runs; `latencyMs`: from the sound reaching the card until the mix takes it; `underruns`: times its sound came too late), `broadcast.insertParams {node, insert}`, `broadcast.diagnose {channel}` → `{steps}`, `broadcast.resetLoudness`, `broadcast.record {node, stage?, seconds, path}` (deferred: a point of the mix to a WAV, with its loudness), `broadcast.play {job}` / `broadcast.playStop` (a multitrack recording into the live mix in place of some channels; event `broadcast.playEnded`). `broadcast.render {job, dir, out}` → `{started}`: a recording through the mix offline, faster than real time, one at a time and with no live mix needed (the process stays busy meanwhile); it writes the master to `out` and the excerpts into `dir`, and reports by events `broadcast.renderProgress {progress}`, then `broadcast.renderDone {report}` or `{error}` (loudness per part, speech-to-pause ratio, tone, every insert's meters, the detection's decisions). With `detect.enabled` and role channels, the detection hears the channels' inputs from the mix thread, on a thread of its own (speech, song or prayer, from each microphone against its own quiet level) and sets the mode the profiles follow (event `broadcast.state {content}`). With a target and a port, the output serves the mix on 127.0.0.1:`port`: for OBS as endless WAV over HTTP (`/mix.wav`), whose reader always starts 200 ms behind on the computer's clock; for the relay as AAC in MPEG-TS over SRT, by an ffmpeg child (`ffmpegPath`) restarted when it exits. A mix block late by more than 20 ms puts the backup leg on air in the same feed. Events `broadcast.state {running?, problem?, leg?, profile?, feed?, cards?}` (on change), `broadcast.event {at, kind, message}`. `broadcast.testFeedDrop`, on test servers only (`CHURCH_HUB_TEST_MIXING_HOOKS=true`), ends a feed's ffmpeg once |
| `card.*` | CH-382 | `card.watch {deviceId, sampleRate?}` → `{run, aheadMs, lateMs}`: how far the card's clock has run ahead of this computer's since the watch `run` began (null in its first seconds), and how late its sound came at worst since the last call (a computer that stalls), for a sound OBS takes from the card itself ([obs-sync.md](obs-sync.md)). Each call keeps the watch going. It is a guest on the card's stream (`Engine::add_guest`): a stream only it uses closes for whoever needs the card, and the next call begins another; `card.stop` |
| `speech.*` | CH-434 | Live Translation's sound, one session at a time: `speech.start {inputDeviceId?, outputDeviceId?, plays?}` listens on a card's first input and, with `plays`, opens the card the translation is heard on (none named: the computer's default one; it joins a card another module runs); events `speech.heard {data}` (40 ms, base64 of 16-bit samples, mono, 16 kHz) and `speech.ended {reason}` (`streamLost`, `failed`); `speech.say {data}` plays 24 kHz samples after what is still being said; `speech.stop` |

The **null device** (`id: "null"`, 32 inputs and outputs at 48 kHz) is always listed last: it runs on a timer with
silence in and nothing out, so tests and machines with no sound card have a device. The **practice card**
(`id: "practice"`, not listed) is the same clock with a band on its inputs (drums, bass, keys, guitar, voices, room,
one part per input): the practice mixer's USB interface, so recording, playback and analysis work without hardware.
The server also opens it for Listen and Monitor audio while the practice mixer is connected (`loopAudioDevice`), so
their e2e specs hear sound without hardware.

**Test cards** are for trying several sound cards without having them. `CHURCH_HUB_TEST_CARDS` names a JSON file,
`[{"id": "mic", "name": "USB microphone", "inputs": 1, "rate": 48000, "hz": 440, "db": -12, "ppm": 120, "unplugged":
false}]`: `devices.list` shows each as `test:<id>` (host `Test`), and it opens like any card, on a clock `ppm` off this
computer's, input n playing a sine of n times `hz` at `db`. The file is read again on a refresh, on opening, and ten
times a second while a card of it runs: one set to `unplugged` goes away as if its cable were pulled, and can come back.
Without the variable none of this is there.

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
  fails, gets a warning), and the e2e global setup runs it before every suite. A Superfactory task's install skips
  it (`CHURCH_HUB_AUDIO_LATER=true` in `superfactory.yaml`): run it yourself before the task's first use of sound.
- `compile.ts` builds it with `--release` for the target it compiles the sidecar for; `tauri.conf.json` ships it as
  `externalBin`, next to the sidecar, where `getAudioProcessPath` looks in the bundle; `church-hub-plugin-host` ships
  beside it the same way.
- The crates have their own workspace and lockfile (`app/tauri/crates`): cpal 0.18 there, while the Tauri shell keeps
  rodio's cpal.
- Windows: every build has the ASIO host, listed before WASAPI, so an X32 or XR18 records all its USB channels on the
  driver's clock. `scripts/asioSdk.ts` fetches Steinberg's ASIO SDK at build time (pinned version and SHA-256, cached in
  `%LOCALAPPDATA%\church-hub\asio-sdk` or `~/.cache/church-hub/asio-sdk`, never committed); `CPAL_ASIO_DIR` names an
  SDK already on the machine instead. bindgen needs LLVM's libclang (GitHub's Windows runners have it). A release fails
  without the SDK; `--if-cargo` (install, e2e) warns and builds without ASIO. The pin is SDK 2.3.4 (the first under
  GPLv3): asio-sys 0.4.0 can't compile 2.3.5's headers, which cpal fixed after that release.
- Checking the Windows build from Linux, with no Windows machine: cross-compile it with
  [cargo-xwin](https://github.com/rust-cross/cargo-xwin) (it fetches Microsoft's CRT and SDK headers) and the
  toolchain's `x86_64-pc-windows-msvc` target. lld-link can be the toolchain's `rust-lld` under that name. Set
  `VCINSTALLDIR` to any folder, so asio-sys doesn't look for Visual Studio's `vcvarsall.bat`:
  `CPAL_ASIO_DIR=<sdk> VCINSTALLDIR=<xwin cache> LIBCLANG_PATH=<llvm lib> cargo xwin build --manifest-path
  app/tauri/crates/Cargo.toml -p church-hub-audio --release --target x86_64-pc-windows-msvc --features asio`.
- **Licence**: the SDK is used under its GPLv3 option, so the audio process and the crates it is built from
  (`church-hub-audio`, `audio-io`, `room-acoustics`, `church-hub-hostfx`, `plugin-protocol`), and the plug-in host
  built with it, are GPL-3.0-or-later (`church-hub-audio/LICENSE` and `NOTICE.md`,
  shipped in the bundle's `licenses/church-hub-audio/`, and named in Settings › About › Credits). It is a separate
  program run over stdin/stdout, so the rest of Church Hub keeps its own terms. The app names the host API "ASIO" as the
  driver lists it and shows no ASIO logo (Steinberg's trademark rules).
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
