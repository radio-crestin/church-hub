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

A heartbeat asks `/info` every 3 s; two misses in a row make it `reconnecting` (writes refused, 409), and the next answer reads every strip again before `connected`: nothing queued while away is replayed. A console that never answered at connect stays `reconnecting` until disconnected.

## The default mix and its overrides (`follow/`)

A **mix layer** holds only the values it sets (`MixValue[]`), in `mix_layers` (this computer's, never synced): the `default` mix, and overrides per `content` kind on screen (`song`, `bible`, `announcement`, `versete_tineri`: works without OBS), per OBS `scene` (its name) and per `song` (its id). `affectsRoom` is true when a layer sets a channel's or the main mix's mute or fader.

- **Effective mix** = default ← content ← scene ← song, merged by parameter (`mixValueKey`): the later layer wins.
- **Following** (`followService`): when the OBS scene changes (`obs/index.ts`, also a scene switched from Church Hub), what the screens show changes kind or song (`onPresentationStateBroadcast`; a new slide of the same song changes nothing), a mix is saved or removed, following resumes or the mixer connects, the console gets only what differs from the effective mix, as one group through `applyAutomation` (applyTracked, `source: 'automation'`). A value only an override sets is remembered as the console had it and written back once no layer sets it (`followBaseline`, forgotten on disconnect). Paused (`mixing_following` in app_settings): nothing is written.
- **The old OBS-scene rules** (`move-scene-mutes-into-mixing.ts`, once): each scene's `mixer_channel_actions` became that scene's override of channel `on` values (unmute, then mute: a channel in both stays muted); an enabled `mixer_config` became the saved console (port 10023 → `x32`, else `xair`); then `mixer_config`, `mixer_channels` and the column were dropped.
- **HTTP** (`routes/mixing-follow.ts`): `GET /api/mixing/mixes` (view), `PUT`/`DELETE /api/mixing/mixes/{default | content/{kind} | scene/{name} | song/{id}}` and `POST /api/mixing/mixes/default/capture` (control), `GET /api/mixing/following` (view: switch, state, moment, active layers, effective mix) and `PUT /api/mixing/following` `{ following }` (control). Edits ping `mixing_changed` with `what: 'mixes'`.
