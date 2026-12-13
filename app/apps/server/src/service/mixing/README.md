# Mixing: the console core (wave 1)

The server side of Mixing: one sound console per Church Hub PC, over OSC, through `@church-hub/mixer-osc` (osc-mcp's MIT console core, vendored in `app/packages/mixer-osc`). This note is the contract for what builds on it: the default mix, its overrides per scene and per song, the old OBS-scene mute rules moving here, and Changes/Undo.

## Consoles

`ConsoleKind` is `x32` (X32/M32, OSC port 10023), `xair` (XR12/16/18, MR18, port 10024) or `practice`: an offline X32 with a small band patched in, kept next to the database (`mixing/mock/practice.scn`), for demos, the UI and e2e.

| | channels | buses | main strip id |
| --- | --- | --- | --- |
| x32, practice | 32 (`ch/01`…) | 16 (`bus/01`…) | `main/st` |
| xair | 16 (`ch/01`…) | 6 (`bus/1`…) | `lr` |

## State model (`types.ts`)

- `MixingStatus`: `state` (`disconnected` · `connecting` · `connected` · `reconnecting`), `console` (kind, host, port, and once it answered: model, name, firmware), `error` (`no_answer` · `connect_failed`).
- `MixState`: `channels`, `buses`, `main`, each a `MixStrip`: `id` (the console's path), `kind`, `number`, `name`, `color`, `on` (false is muted), `level` (fader dB, -90 is -∞).
- Sends are not in `MixState` (32 × 16 on an X32); `applyMix` reads a send's current value when it writes one.

## API

In-process (`service/mixing/index.ts`):

- `connectConsole(address)`, `disconnectConsole()`, `getMixingStatus()`.
- `readMixState(): MixState`: from the live cache (the console's strips are read on connect and on every reconnect, and followed through /xremote). Throws `MixingNotConnectedError` unless connected.
- `applyMix(changes: MixValue[]): Promise<{ applied, failed }>`: writes in order, each read back. Every change is checked against the console first (`MixingInputError`: nothing written). Each `applied` entry is `{ change, before, after }`: `before` is what an undo writes back. A change the console doesn't take stops the rest (`failed`).
- `onMixingEvent(listener)`: `{ type: 'status', status }` on every status change, `{ type: 'strips', strips }` with the strips that changed (batched every 100 ms), whoever changed them: the desk, X32-Edit, X Air Edit, or `applyMix`.
- `discoverConsoles({ host?, port? })`: `/xinfo` on the LAN's broadcast addresses, or one address.

`MixValue` is typed and console-agnostic, so a stored mix works on any console:

```ts
type MixTarget =
  | { kind: 'channel'; number: number }
  | { kind: 'bus'; number: number }
  | { kind: 'main' }
  | { kind: 'send'; channel: number; bus: number } // a channel's send into a bus
type MixValue =
  | { target: MixTarget; param: 'on'; value: boolean }
  | { target: MixTarget; param: 'level'; value: number } // dB, -90…+10
```

X Air sends have no on switch: write `level` -90 instead. There is no raw OSC from clients.

HTTP (`routes/mixing.ts`, OpenAPI in `openapi/paths/mixing.ts`):

| Route | Permission |
| --- | --- |
| `GET /api/mixing/status` | `mixing.view` |
| `GET /api/mixing/state` (409 when not connected) | `mixing.view` |
| `POST /api/mixing/apply` `{ changes: MixValue[] }` (400 bad change, 409 not connected, 502 `failed`) | `mixing.control` |
| `POST /api/mixing/discover` `{ host?, port? }` | `mixing.setup` |
| `POST /api/mixing/connect` `{ kind, host?, port? }`: saves it (app setting `mixing_console`, never synced), connects again at start | `mixing.setup` |
| `POST /api/mixing/disconnect`: forgets it | `mixing.setup` |

WebSocket: `mixing_changed` with `{ what: 'status' | 'strips', updatedAt }` and nothing else; a page reads the status or the state again through the routes above, which check `mixing.view` on every request (so a permission taken away applies at once). Console data never goes out on the socket. In-process listeners (`onMixingEvent`) get the full events. `/api/mixing` is PC-only in the web app.

## Connection

A heartbeat asks `/info` every 3 s; two misses in a row make it `reconnecting` (writes refused, 409), and the next answer reads every strip again before `connected`: nothing queued while away is replayed. A console that never answered at connect stays `reconnecting` until disconnected. The existing livestream mixer (`service/livestream/mixer`) still runs beside it until the scene rules move here.

## For wave 2: a default mix with overrides

A suggested shape, not built yet:

```ts
interface MixLayer {
  id: number
  scope: 'default' | 'scene' | 'song' // scene: an OBS scene name or a program content type; song: a song id
  key: string | null                   // null for the default
  values: MixValue[]
}
```

- The effective mix is `default`, then the scene's layer, then the song's: merge by `(target, param)` (for example `channel:3:on`, `send:1:5:level`), last wins. Apply only what differs from the console (compare with `readMixState()` and a send read), as one `applyMix` call, and log the returned `applied` as one batch: undo writes each `before` back unless the console has since changed it (an `on`/`level` the operator moved, seen as a `strips` event from `onMixingEvent`).
- The old OBS-scene rules (`mixerChannelActions`, `/ch/NN/mix/on` mute/unmute in `service/livestream/mixer/scene-handler.ts`) migrate as scene layers of `{ target: channel, param: 'on' }` values; then `service/livestream/mixer`, its routes and `mixer_config`/`mixer_channels` can go. The plan prefers stream-bus sends over main mutes; the layer shape takes either.
- `applyMix` writes and reads back one value at a time (an X32 answers in milliseconds). Fades or many values per second would want a write without read-back, added to `applyMix` rather than beside it.

## Changes: the one tracked write path (wave 2)

Every write to the console goes through `applyTracked` (`changes/applyTracked.ts`), never `applyMix` directly: it is what logs the change, keeps the operator's locks and applies the safety limits.

```ts
type TrackedSource = 'operator' | 'automation' | 'undo' | 'ai'

applyTracked({
  changes: MixValue[],
  source: TrackedSource,
  reason: string | null,  // what it was for: "Amazing grace", "Scene: Predica"
  groupId?: string,        // changes undone together (one override switch); made when omitted
  userId?: number | null,  // the person who asked (operator, undo, an applied AI proposal)
  userRule?: boolean,      // the user's own moved mute rules: no protected-strip or step checks
}): Promise<{
  groupId: string,
  applied: MixChange[],    // logged: id, before → after, source, reason, time, user
  skipped: MixChange[],    // logged too, with skipReason
  failed: { change: MixValue; error: string } | null,
}>
```

- It throws as `applyMix` does (`MixingNotConnectedError`, `MixingInputError`): nothing written, nothing logged.
- Each applied and skipped change is a row of `mixing_changes`, and `mixing_changed` goes out with `what: 'changes'`.
- `automation` and `ai` changes to a parameter the operator holds are skipped (`locked`), as are those the safety limits refuse (`protected`, `step_too_large`, `rate_limited`). `operator` and `undo` are never skipped.
- A parameter's key, the same on every console: `mixValueKey(target, param)`, e.g. `channel:3:level`, `send:1:5:on`, `main:on`.
