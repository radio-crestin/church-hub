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
                                              Engine: one duplex stream per device,
                                              running a graph of the modules' nodes
```

## Protocol

One JSON object per line, UTF-8, both ways.

- **Request** (server → process): `{"id": 7, "action": "devices.list", "args": {"refresh": true}}`. `id` is a number the
  server picks; `args` may be left out.
- **Reply** (process → server), exactly one per request, in order: `{"id": 7, "result": {...}}` or
  `{"id": 7, "error": {"code": "bad_request", "message": "..."}}`.
  - `bad_request`: the args don't fit the action (unknown fields are refused).
  - `unknown_action`: no module has that action.
  - `failed`: the action ran and failed (the device is gone, the format is refused).
- **Event** (process → server), no `id`: `{"event": "devices.streamLost", "deviceId": "...", "reason": "..."}`.

The server adds its own codes on `AudioProcessError`: `unavailable` (the binary is missing or the process stopped) and
`timeout`. Over REST, `unavailable` and `timeout` answer 503, `failed` 409.

## Modules

Each module owns one namespace of actions and is listed in `src/modules/mod.rs`. A module adds nodes to a device's graph
through the engine; the engine opens a device's stream with its first node and closes it with its last.

| Namespace | Owner | Actions |
| --- | --- | --- |
| `process.*` | the registry | `process.hello` → `{version, pid, modules}` |
| `devices.*` | CH-292 | `devices.list {refresh?}` → `{devices}` (the null device last); `devices.streams` → the open streams, their latency and stats |
| `record.*` | CH-292 | multitrack recording and playback |
| `fx.*` | CH-295 | effects |
| `listen.*`, `monitor.*` | CH-293 | listening and monitor mixes |
| `measure.*` | CH-294 | measurements |

The **null device** (`id: "null"`, 32 inputs and outputs at 48 kHz) is always listed last: it runs on a timer with
silence in and nothing out, so tests and machines with no sound card have a device.

## Lifecycle

- The server starts the process on the first `audioRequest` (`audioSidecarClient.ts`).
- `process.busy {busy}` says when the first stream opens and the last one closes.
- When it is not busy and nothing was asked for 30 s, the server closes the process's stdin; the process drops every
  stream and exits. The next request starts it again.
- If the server dies, its end of the pipe closes and the process exits the same way: it never outlives the sidecar.
- A stream whose device disappears or changes format is dropped and reported with `devices.streamLost`.
- When the process exits, pending requests fail with `unavailable` and the client emits `process.exited {code, busy}`.

## Logging

The process logs to stderr as `[level] message`; the server forwards each line to the mixing logger at that level.
`CHURCH_HUB_AUDIO_LOG` sets the level (`error`, `warning`, `info`, `verbose`, `debug`, `trace`; default `info`); with `DEBUG=true` or
`MIXING_DEBUG=true`, the server starts it at `debug`.

## Build and bundle

- `bun run build:audio` in `app/apps/server` builds it into `app/tauri/bin/church-hub-audio-<triple>[.exe]`, where the
  server finds it in development and e2e. `bun install` runs it with `--if-cargo` (a machine without Rust, or whose build
  fails, gets a warning), and the e2e global setup runs it before every suite.
- `compile.ts` builds it with `--release` for the target it compiles the sidecar for; `tauri.conf.json` ships it as
  `externalBin`, next to the sidecar, where `getAudioProcessPath` looks in the bundle.
- The crates have their own workspace and lockfile (`app/tauri/crates`): cpal 0.18 there, while the Tauri shell keeps
  rodio's cpal.
- Windows: with `CPAL_ASIO_DIR` pointing at Steinberg's ASIO SDK (fetched at build time, never committed), the build
  adds the ASIO host.
- macOS: the binary is signed with `app/tauri/entitlements/audio.plist`, which grants only audio input.
- `bun run smoke:sidecar` checks that the compiled sidecar finds it next to itself and lists the sound cards.

## Debugging by hand

```sh
app/tauri/bin/church-hub-audio-<triple> --version
app/tauri/bin/church-hub-audio-<triple> --list-devices
printf '%s\n' '{"id":1,"action":"process.hello"}' '{"id":2,"action":"devices.list"}' | app/tauri/bin/church-hub-audio-<triple>
```
