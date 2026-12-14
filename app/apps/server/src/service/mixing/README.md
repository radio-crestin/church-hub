# Mixing: the console core (wave 1)

The server side of Mixing: one sound console per Church Hub PC, over OSC, through `@church-hub/mixer-osc` (osc-mcp's MIT console core, vendored in `app/packages/mixer-osc`). This note is the contract for what builds on it: the default mix, its overrides per scene and per song, the old OBS-scene mute rules moving here, and Changes/Undo.

## Consoles

`ConsoleKind` is `x32` (X32/M32, OSC port 10023), `xair` (XR12/16/18, MR18, port 10024) or `practice`: the **demo mixer** ("Demo mixer (X32)" in the app), an X32 simulated in this process (`MockDriver`), never on the network, with a church's channels on 1–16 (Pastor, Amvon, Voce 1–4, Cor 1–2, Pian, Orgă, Chitară, Bas, Tobe, Playback L/R, Video), monitors, a stream bus and DCAs (`mock-scene.ts` in `@church-hub/mixer-osc`). It connects as `DEMO_CONSOLE` (`demoConsole.ts`, host `demo`) and keeps its scene next to the database (`mixing/mock/demo.scn`); a console saved before as host `practice` keeps its `practice.scn`. Setup and the empty Mixing page offer it ("Try the demo mixer"); the landing's demo runs it in its browser server, in memory (`docs/landing-demo.md`). Also used by the e2e specs.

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

`MixValue` is typed; mutes and faders are console-agnostic, so a stored mix of them works on any console:

```ts
type MixTarget =
  | { kind: 'channel'; number: number }
  | { kind: 'bus'; number: number }
  | { kind: 'main' }
  | { kind: 'send'; channel: number; bus: number } // a channel's send into a bus (X Air: 7-10 are the effect sends)
  | { kind: 'console' } // a setting of the whole console
type MixValue =
  | { target: MixTarget; param: 'on'; value: boolean }
  | { target: MixTarget; param: 'level'; value: number } // dB, -90…+10
  | { target: MixTarget; param: `${string}/${string}`; value: number | string } // any other setting
```

Every other setting of the console's parameter table (`console/consoleParameters.ts`, from the vendored driver: pan, input, EQ, gate, compressor, sends' pan and tap, delay, insert, DCA and mute-group assignment, names and colours, DCAs, mute groups, effects, routing, links) is a path under its strip (`mix/pan`, `preamp/hpf`, `eq/1/g`, `dyn/ratio`) or, for the `console` target, from the root (`dca/1/fader`, `config/mute/1`, `fx/1/par/01`). Its value is the table's: dB, Hz, ms, % or a choice (`ON`, `LCut`), checked against the table when parsed (on the X32's or the X Air's, whichever has it, so a mix is saved before any console is connected) and again by the driver when written. A strip's mute and fader are only ever `on` and `level`; a strip's setting is never set through the `console` target. The console's status, preferences and commands (`/-stat`, `/-prefs`, `/-action`, `/-snap`) and what it only reports are not settings. These settings go through the same writes, log, undo, locks and following as mutes and faders, and a setting moved on the console is the operator's too.

X Air sends have no on switch: write `level` -90 instead. There is no raw OSC from clients: only the settings of the table.

HTTP (`routes/mixing.ts`, OpenAPI in `openapi/paths/mixing.ts`):

| Route | Permission |
| --- | --- |
| `GET /api/mixing/status` | `mixing.view` |
| `GET /api/mixing/state` (409 when not connected) | `mixing.view` |
| `GET /api/mixing/settings?prefix=ch/01` (a strip, `fx/1`, `dca`; at most 400; 409 when not connected): each setting's `target`, `param`, `address`, `description`, `type`, `unit` and the console's `value` now | `mixing.view` |
| `POST /api/mixing/apply` `{ changes: MixValue[] }` (400 bad change, 409 not connected, 502 `failed`) | `mixing.control` |
| `POST /api/mixing/discover` `{ host?, port? }` | `mixing.setup` |
| `POST /api/mixing/connect` `{ kind, host?, port? }`: saves it (app setting `mixing_console`, never synced), connects again at start (`startMixing`, which also wires the socket, following and the operator's watch) | `mixing.setup` |
| `POST /api/mixing/disconnect`: forgets it | `mixing.setup` |

WebSocket: `mixing_changed` with `{ what: 'status' | 'strips', updatedAt }` and nothing else; a page reads the status or the state again through the routes above, which check `mixing.view` on every request (so a permission taken away applies at once). Console data never goes out on the socket. In-process listeners (`onMixingEvent`) get the full events. `/api/mixing` is PC-only in the web app.

## Connection

A heartbeat asks `/info` every 3 s; two misses in a row make it `reconnecting` (writes refused, 409), and the next answer reads every strip again before `connected`: nothing queued while away is replayed. A console that never answered at connect stays `reconnecting` until disconnected.

## The default mix and its overrides (`follow/`)

A **mix layer** holds only the values it sets (`MixValue[]`), in `mix_layers` (this computer's, never synced): the `default` mix, and overrides per `scene` and per `song` (its id). A scene is one of Church Hub's own scenes (`obs_scenes`, made in the app or found in OBS), keyed by its `obsSceneName`: unique and never renamed (only its display name is), and the name OBS reports. Scenes work without OBS: switching one in Church Hub (the Live Stream page, a shortcut, a program's scene item, scene automation) goes through `switchScene`, which sets the current scene whether or not OBS is connected; that is what following hears. Deleting a scene or a song never removes its override (that needs `mixing.control`): the layer stays, `orphaned: true` in `GET /api/mixing/mixes`, until someone removes it in Mixing; a scene created again under the same name uses it again. `affectsRoom` is true when a layer sets a channel's or the main mix's mute or fader.

- **Effective mix** = default ← scene ← song, merged by parameter (`mixValueKey`): the later layer wins. Another trigger (the kind of content on screen, for churches without OBS) would be one more scope in `LAYER_ORDER` and `momentKey`.
- **Leaving an override** (the user's rule, 2026-12-14: "go back to the default mix"): a value the default sets returns to the default's value; a value only an override set returns to what the console had before that override took it. So Sermon mutes the choir, Break has no rule, and the choir comes back as the default mix has it.
- **Following** (`followService`): when the scene changes (in Church Hub or in OBS, `obs/index.ts`), a song goes on or off the screen (`onPresentationStateBroadcast`; a new slide of the same song changes nothing), a mix is saved or removed, following resumes or the mixer connects, the console gets only what differs from the effective mix, as one group: `applyTracked({ source: 'automation', userRule: true, reason, groupId })`. Every layer is the user's own saved setting, so `userRule` lifts the protected-strip and 10 dB step checks (a saved song override may lower the preacher's channel); the operator's locks and the rate limit still apply. A value only an override sets is remembered as the console had it and written back once no layer sets it (`followBaseline`, forgotten on disconnect). Paused (`mixing_following` in app_settings): nothing is written.
- **The old OBS-scene rules** (`move-scene-mutes-into-mixing.ts`, once): each scene's `mixer_channel_actions` became that scene's override of channel `on` values (unmute, then mute: a channel in both stays muted); an enabled `mixer_config` became the saved console (port 10023 → `x32`, else `xair`); then `mixer_config`, `mixer_channels` and the column were dropped.

| Route | Permission |
| --- | --- |
| `GET /api/mixing/mixes` → `MixLayer[]` `{ scope, key, values, affectsRoom, orphaned, updatedAt }` | `mixing.view` |
| `PUT /api/mixing/mixes/{default \| scene/{name} \| song/{id}}` `{ values }` (400 bad value, 404 no such song) | `mixing.control` |
| `PATCH /api/mixing/mixes/{…}` `{ set?: MixValue[], remove?: { target, param }[] }`: one setting at a time, the rest kept; creates the layer, removes it when left empty (`data: null`) | `mixing.control` |
| `DELETE /api/mixing/mixes/{…}` (404 none) | `mixing.control` |
| `POST /api/mixing/mixes/default/capture` `{ params? }`: the console's values as the default (409 not connected) | `mixing.control` |
| `GET /api/mixing/following` → `{ following, state: following \| paused \| disconnected, moment: { obsScene, songId }, activeLayers, effective }` | `mixing.view` |
| `PUT /api/mixing/following` `{ following }` | `mixing.control` |

Edits, the switch and a new moment ping `mixing_changed` with `what: 'mixes'`.

## Changes: the one tracked write path (wave 2)

Every write to the console goes through `applyTracked` (`changes/applyTracked.ts`), never `applyMix` directly: it is what logs the change, keeps the operator's locks and applies the safety limits. `POST /api/mixing/apply` is `applyTracked` with source `operator`.

```ts
type TrackedSource = 'operator' | 'automation' | 'undo' | 'ai'

applyTracked({
  changes: MixValue[],
  source: TrackedSource,
  reason: string | null,  // what it was for: "Amazing grace", "Scene: Predica"
  groupId?: string,        // changes undone together (one override switch); made when omitted
  userId?: number | null,  // the person who asked (operator, undo, an applied AI proposal)
  userRule?: boolean,      // the user's saved settings (default mix, scene/song overrides, moved mute rules): no protected-strip or step checks
}): Promise<{
  groupId: string,
  applied: MixChange[],    // logged: id, before → after, source, reason, time, user
  skipped: MixChange[],    // logged too, with skipReason
  failed: { change: MixValue; error: string } | null,
}>
```

- It throws as `applyMix` does (`MixingNotConnectedError`, `MixingInputError`): nothing written, nothing logged.
- An entry (`MixChange`): `{ id, groupId, source, reason, change, before, after, status, skipReason, undoOf, undoneBy, user: { id, name } | null, at }`; a lock (`MixLock`): `{ key, target, param, since }`.
- Each applied and skipped change is a row of `mixing_changes` (`id`, `group_id`, `source`, `reason`, `param_key`, `value` (the MixValue asked for), `before_value`, `after_value`, `status` applied/skipped, `skip_reason`, `undo_of`, `user_id`, `user_name`, `created_at`; the newest 20 000 are kept), and `mixing_changed` goes out with `what: 'changes'`.
- A parameter's key, the same on every console: `mixValueKey(target, param)`, e.g. `channel:3:level`, `send:1:5:on`, `main:on`, `channel:3:eq/1/g`, `console:dca/1/fader`.

### The operator always wins

- `applyMix` announces each address it writes and confirms the value (`OwnWrites`, ported from osc-mcp's mixer-watcher): the console's echo of it is Church Hub's own. Any other report of a mix parameter (the desk, X32-Edit, X Air Edit, another app writing the practice mixer) is an outside change (`console/outsideChanges.ts`).
- An outside change, or an `operator` write, locks that parameter (`mixing_locks`, "Manual until resumed"). `automation` and `ai` writes to it are skipped as `locked`. `operator` and `undo` are never skipped. A program change doesn't take it back: only `POST /api/mixing/locks/resume` (`{ all: true }` or `{ keys }`) does, or disconnecting the mixer (which resumes all). Locks survive a restart. Changes made while the console was unreachable are read on reconnect, not locked.
- An outside change is logged as source `console`, one row per knob turn (`KnobChanges`: saved 400 ms after the move starts, rewritten as it goes on, a new change after 10 s of rest). Its `before` is null for a send Church Hub hadn't read, and such a change can't be undone.

### Safety limits (`changes/guard/safetyLimits.ts`)

For `automation` and `ai` only:

- `protected`: never mute (`on` false) or lower the main mix, or the preacher's channel strip (`mixing_preacher_channel`, `PUT /api/mixing/safety`). `userRule: true` passes.
- `step_too_large`: a level may move at most `MAX_LEVEL_STEP_DB` (10 dB) from what the console has. `userRule: true` passes, and so does automation fading a send fully out or back in (to or from `OFF_DB`, -90: how X Air mutes a send).
- `rate_limited`: at most `MAX_WRITES_PER_PARAMETER` (4) writes to one parameter per `RATE_WINDOW_MS` (10 s), and one `ai` change set per `MIN_AI_SET_INTERVAL_MS` (10 s).

### Undo

`undoChange(id, { force, userId })`, `undoGroup(groupId, { force, userId })`: write each change's `before` back through applyTracked (source `undo`, `undo_of` the change), newest first, as one new group. Refused per change (`refused`: `changed_since` with the console's `current`, `already_undone`, `not_undoable`) unless `force`; a group undoes the rest and leaves out what was undone already.

### Routes

| Route | Permission |
| --- | --- |
| `GET /api/mixing/changes?limit&before` (newest first; `nextBefore` pages) | `mixing.view` |
| `POST /api/mixing/changes/{id}/undo` `{ force? }` (404 none, 409 refused) | `mixing.control` |
| `POST /api/mixing/changes/groups/{groupId}/undo` `{ force? }` | `mixing.control` |
| `GET /api/mixing/locks` | `mixing.view` |
| `POST /api/mixing/locks/resume` `{ all: true }` or `{ keys }` | `mixing.control` |
| `GET /api/mixing/safety` (the preacher's channel and the limits) | `mixing.view` |
| `PUT /api/mixing/safety` `{ preacherChannel }` | `mixing.setup` |
| `POST /api/mixing/test/apply-tracked` (test servers only, `CHURCH_HUB_TEST_MIXING_HOOKS=true`) | `mixing.control` |

`mixing_changed` also carries `what: 'changes'` and `what: 'locks'`.
