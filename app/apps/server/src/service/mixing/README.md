# Mixing: the console core

The server side of Mixing: one sound console per Church Hub PC, over OSC, through `@church-hub/mixer-osc` (osc-mcp's MIT console core, vendored in `app/packages/mixer-osc`). This note is the contract for what builds on it: the default mix, its overrides per scene and per song, the old OBS-scene mute rules moving here, and Changes/Undo.

## Consoles

`ConsoleKind` is `x32` (X32/M32, OSC port 10023), `xair` (XR12/16/18, MR18, port 10024) or `practice`: an offline X32 with a small band patched in, kept next to the database (`mixing/mock/practice.scn`), for demos, the UI and e2e. It stores every parameter, so the whole model works on it.

| | channels | aux in / returns | buses | FX sends | matrices | DCAs | main | effects | sends per channel |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| x32, practice | 32 (`ch/01`) | 8 aux in (`auxin/01`), 8 FX returns (`fxrtn/01`) | 16 (`bus/01`) | none | 6 (`mtx/01`) | 8 (`dca/1`) | `main/st` | 8 (`fx/1`) | 16 |
| xair | 16 (`ch/01`) | aux (`rtn/aux`), 4 FX returns (`rtn/1`) | 6 (`bus/1`) | 4 (`fxsend/1`) | none | 4 (`dca/1`) | `lr` | 4 (`fx/1`) | 10 (7-10 feed the FX sends) |

Several consoles can be saved (Settings › Consoles, `consoles/`, app setting `mixing_consoles`); one is connected at a time (`mixing_console`, connected again at start).

## State model (`types.ts`)

- `MixingStatus`: `state` (`disconnected` · `connecting` · `connected` · `reconnecting`), `console` (kind, host, port, and once it answered: model, name, firmware), `error` (`no_answer` · `connect_failed`).
- `MixState`: the desk: `channels`, `returns` (aux in and FX returns), `buses`, `fxSends`, `matrices`, `dcas`, `main`, each a `MixStrip`: `id` (the console's path), `kind`, `number`, `name`, `color`, `on` (false is muted), `level` (fader dB, -90 is -∞), `pan` (-100…100, null where the strip has none), `dcas` (the DCA numbers it is in).
- Everything else (EQ, dynamics, gate, insert, sends, preamp, effects) is read per block: `readTargetParams(target)` lists a block's parameters with their type, unit and value now.

## API

In-process (`service/mixing/index.ts`):

- `connectConsole(address)`, `disconnectConsole()`, `getMixingStatus()`.
- `readMixState(): MixState`: from the live cache (the strips are read on connect and on every reconnect, and followed through /xremote). Throws `MixingNotConnectedError` unless connected.
- `readTargetParams(target): MixParamInfo[]`: every parameter of a strip, a send, an effect or a preamp, with its metadata and value (a channel also lists its preamp's).
- `applyMix(changes: MixValue[]): Promise<{ applied, failed }>`: writes in order, each read back. Every change is checked against the console's metadata first (`MixingInputError`, nothing written: unknown parameter, out of range, read-only). Each `applied` entry is `{ change, before, after }`: `before` is what an undo writes back. People and agents write through `applyTracked` (Changes below), never `applyMix`.
- `onMixingEvent(listener)`: `status`, `strips` (the strips that changed, batched every 100 ms), `params` (the blocks whose other parameters changed), `changes`, `mixes`, `consoles`; whoever changed them: the desk, X32-Edit, X Air Edit, or Church Hub.
- `discoverConsoles({ host?, port? })`: `/xinfo` on the LAN's broadcast addresses, or one address.

`MixValue` is typed and console-agnostic, so a stored mix works on any console of the same family:

```ts
type MixTarget =
  | { kind: 'channel' | 'auxin' | 'fxreturn' | 'bus' | 'fxsend' | 'matrix' | 'dca'; number: number }
  | { kind: 'main' }
  | { kind: 'send'; channel: number; bus: number } // a channel's send into a bus
  | { kind: 'fx'; number: number } // an effect slot
  | { kind: 'headamp'; number: number } // a preamp
  | { kind: 'console' } // any other parameter: `param` is its OSC address
type MixValue = {
  target: MixTarget
  // `on` (true is unmuted), `level` (dB), `name`, `color`, or the path below the
  // target as the console names it: `mix/pan`, `preamp/hpf`, `gate/thr`,
  // `dyn/ratio`, `eq/2/g`, `insert/on`, `grp/dca`, `par/01`
  param: string
  value: boolean | number | string // an OFF/ON switch is a boolean
}
```

A value written by its console address (`{ kind: 'console' }, param: '/ch/01/mix/fader'`) is stored and logged in its typed form, so undo matches however it was written. X Air sends have no on switch: write `level` -90 instead.

**A drag is one change.** `POST /api/mixing/apply` takes `gesture: { id, end }`: every move of one drag rewrites the same row of the change log (the first `before`, the last `after`), and the drag ends with `end: true` or after 1.5 s without a move. This is AI Mixing's `osc_set_live`.

HTTP (`routes/mixing.ts`, `routes/mixing-consoles.ts`, `routes/mixing-meters.ts`, OpenAPI in `openapi/paths/mixing*.ts`):

| Route | Permission |
| --- | --- |
| `GET /api/mixing/status` | `mixing.view` |
| `GET /api/mixing/state` (409 when not connected) | `mixing.view` |
| `GET /api/mixing/params?target=channel:3` | `mixing.view` |
| `GET /api/mixing/parameters?section=eq` | `mixing.view` |
| `POST /api/mixing/apply` `{ changes: MixValue[], gesture? }` (400 bad change, 409 not connected, 502 `failed`) | `mixing.control` |
| `POST /api/mixing/discover` `{ host?, port? }` | `mixing.setup` |
| `POST /api/mixing/connect` `{ kind, host?, port?, name? }`: saves it and connects (again at start) | `mixing.setup` |
| `POST /api/mixing/disconnect` | `mixing.setup` |
| `GET /api/mixing/consoles` | `mixing.view` |
| `POST /api/mixing/consoles`, `PUT` / `DELETE /api/mixing/consoles/:id`, `POST /api/mixing/consoles/:id/connect` | `mixing.setup` |
| `GET /api/mixing/mixers`: the consoles and the virtual mixers, with their configurations | `mixing.view` |
| `POST /api/mixing/mixers/:mixer/configurations` `{ name }`, `PUT` / `DELETE …/:configId`, `POST …/:configId/save`, `POST …/:configId/apply` `{ dryRun? }` | `mixing.control` |
| `POST /api/mixing/meters/ticket`: a one-time ticket for watching meters on /ws | `mixing.view` |
| `GET /api/mixing/meters/streaming`: whether the console streams levels and the analyser now | `mixing.view` |
| `GET /api/mixing/meters?category=`, `GET /api/mixing/levels`, `GET /api/mixing/rta` | `mixing.view` |
| `POST` / `DELETE /api/mixing/rta/recording`, `GET /api/mixing/rta/recording/summary`, `GET /api/mixing/rta/recording/spectrogram` (PNG) | `mixing.view` |

WebSocket: `mixing_changed` with `{ what, targets?, updatedAt }` and nothing else (`targets`: the block keys of a `params` event). `params` goes only to the sockets that sent `mixing_subscribe` `{ on: true }` (a Mixing page on screen; `{ on: false }` when it leaves or hides), never to projector screens (CH-259); a page reads again only what changed, through the routes above, which check `mixing.view` on every request (so a permission taken away applies at once). No other console data goes out on the socket. `/api/mixing` is PC-only in the web app.

## Meters, the analyser and spectrograms (`meters/`)

Meters are the one stream the socket carries, and only on demand (CH-259):

- **Who watches.** A page sends `mixing_meters` `{ sets: ['levels', 'rta'], rtaSource, ticket }` while its meters are on screen (the page visible and the component mounted; another window's focus doesn't stop them, as in X AIR Edit) and `{ sets: [] }` when they are not; closing the socket stops it too. The socket carries no user, so the first message shows a one-time ticket from `POST /api/mixing/meters/ticket` (`mixing.view`). An agent's read leases them for 10 s (`meterLease.ts`), a recording for its length. `meterWatches.ts` keeps them all; a recording, else the newest analyser watcher with a source, decides what it measures (a strip of this console, never a DCA). Syncs run one at a time, each on the watchers of its moment.
- **The console streams only while someone watches.** `syncConsoleMeters()` starts and stops the driver's meter subscription and its analyser (`startMeters`/`startRta`), following the connection (`followConnection.ts`).
- **How the consoles send them.** Both stream a bank every 50 ms for 10 s per subscription. An X32 gets `/meters ,si <bank> 1` again every 7 s and simply isn't asked once nobody watches. An X Air is subscribed as X AIR Edit does (T-298, read off its traffic): `/batchsubscribe ,ssiii meters/1 /meters/1 0 0 1`, answered under that name (`meters/1`, no slash), renewed by `/renew ,s meters/1` every 2 s, subscribed afresh every 10 s and `/unsubscribe`d when nobody watches, so it stops at once; `/xremote(nfb)` is renewed every 2 s too. X32 banks (`x32-meters.ts`, after P. Maillot's protocol notes and X32 emulator): `/meters/0` channels, aux ins and FX returns; `/meters/1` the channels' inputs, then their gate and compressor gain reduction; `/meters/2` buses, matrices and the main, then their compressors; `/meters/15` the analyser, 100 bands as int16 dB × 256. The practice mixer fills the same banks, so `foldMeterBank` reads both alike.
- **Frames.** `consoleMeters.ts` folds the driver's banks (`foldMeterBank.ts`) and sends them as they arrive (the banks that came in one turn of the event loop as one frame, `endOfTurn.ts`; no timer, so nothing waits or is dropped) to the sockets that watch: `mixing_meters` `{ levels: { [strip]: dB | [L, R] }, gr: { [strip]: { gate?, comp? } } }` (the loudest since the last frame; channels before the fader, buses and the main after it) and `mixing_rta` `{ bins, source }` (100 bands, 20 Hz to 18.66 kHz).
- **Pages draw them** in the browser (`features/mixing/meters` in the client), outside React on one `requestAnimationFrame` loop that runs only while frames come: strip meters (instant attack, a 24 dB/s fall, a 1.5 s peak hold; a strip silent for a second rests, so a hiccup never drops a bar) with peak hold and a clip light in `clip` that holds until clicked, gain reduction beside the gate's and the compressor's curves, the analyser under the EQ curve and as its own panel (spectrum or spectrogram, a luminance-only ramp).
- **Agents get images.** `latestSpectrogram` renders the latest recording as a greyscale PNG on the server (`spectrogram/`: pure TypeScript, no native canvas, at most 4 megapixels), served by `GET /api/mixing/rta/recording/spectrogram`; the MCP server (area 4) returns it as image content.
- **Recordings** keep each moment in tenths of a dB (an hour is about 13 MB) and pin the analyser to their strip until they end; a page choosing another strip meanwhile doesn't move it. With no strip, a recording keeps what the console measures.
- **The practice mixer** makes believable meters and analyser frames from its scene: a channel's name picks its sound (kick, bass, voice…), its EQ and high-pass shape it, a raised trim clips.

## Service functions for agents (`tools/`)

Each AI Mixing tool and console command is one function here, which the MCP server (area 4) maps one-to-one; writes go through `applyTracked`, so they are logged, guarded and undoable like the operator's.

| AI Mixing | Function |
| --- | --- |
| `osc_list_devices`, `device_list`, `/osc-status` | `listConsoles` |
| `get_active_device` | `getActiveConsole` |
| `osc_connect_device`, `/osc-connect` | `connectMixer` |
| `osc_disconnect_device`, `/osc-disconnect` | `disconnectMixer` |
| `osc_remove_device`, `device_remove` | `removeConsole` |
| `device_add` | `addConsole` |
| `device_add_software_mixer` | `createVirtualMixer` (`mixer_create`; one virtual mixer is there from the start) |
| `device_update` | `updateConsole` |
| `device_duplicate` | `duplicateConsole` |
| `osc_get_state`, `osc_get_scene` | `getMixerState` |
| `osc_get_parameter`, `/osc-get` | `getParameters` |
| `osc_set_parameter`, `osc_set_live`, `/osc-set` | `setParameters` (a `gesture` for live) |
| `osc_list_parameters`, `/osc-params` | `listParameters` |
| `osc_watch_scene` | `waitForMixerChange` |
| `osc_undo_change`, `/osc-undo` (one change, newest first) | `undoChange`, `undoGroup` (`changes/undo`) |
| `osc_list_changes`, `/osc-undo` (list) | `listChanges` (filters: `sources`, `targets`, `since`, `until`, `groupId`, `ids`) |
| `osc_diff_changes`, `/osc-undo` (diff) | `netChanges`, grouped per strip and section by `groupDiff` (filters also by `agents`) |
| `osc_take_snapshot`, `/osc-snapshot` | `takeSnapshot` (`capture` for Capture) |
| `osc_restore_snapshot` | `restoreScene` (`strips`, `categories`, `dryRun`) |
| `osc_push_snapshot` | `pushSnapshot` (`restoreScene`, all of it) |
| `osc_export_snapshot`, `osc_backup_export` | `exportSceneFile` (never over a file) |
| `osc_import_snapshot`, `osc_backup_import` | `importSceneFile` (a file id `listSceneFiles` found, never a path), `importScene` (the text) |
| `osc_backup_create` | `createConsoleBackup` |
| `osc_backup_list` | `listScenes({ kind, consoleId })` (backups by default) |
| `osc_backup_update` | `renameScene` |
| `osc_backup_diff`, `/osc-snapshot` (compare) | `diffScene` (to `now` or another scene), grouped by `groupDiff` |
| `osc_backup_restore`, `/osc-undo` (restore) | `restoreScene` |
| `osc_backup_files` | `listSceneFiles` (ids and folder keys, no paths) |
| `osc_list_sessions` | `listChangeGroups`: the log's change sets (an agent's session is its sets) |
| `list_mixers` | `listMixers` (`mixers/`) |
| `mixer_configuration_save` | `saveConfiguration` |
| `mixer_configuration_apply` | `applyConfiguration` (`dryRun`) |
| `osc_read_session` | `listChanges` + `netChanges` of one set or one agent |
| `osc_backup_delete` | `deleteScene` |
| (watching the console) | `watchConsole` (a lease) |
| `data_backup_create` | `runLocalBackup`, `uploadBackup` (`service/backup`) |
| `data_backup_list` | `listLocalBackups`, `listBackups` (`service/backup`), `readDataNotice` (`service/data-notice`) |
| `app_data_backup_export` | `exportAppData` (`service/backup`: a copy in Documents/Church Hub/Backups) |
| `app_data_backup_files` | `findAppDataFiles` (`service/backup`: the backup folder, the exports, Downloads, Desktop) |
| `app_data_backup_import` | `importAppDataFile` (`service/backup`: into the backup folder, replacing nothing) |
| `app_data_backup_restore` | `restoreLocalBackup`, `restoreBackup` (`service/backup`) |
| `app_data_backup_settings` | `getBackupConfig`, `upsertBackupConfig` (`service/backup`) |
| `app_data_notice_dismiss` | `dismissDataNotice` (`service/data-notice`: the notice an older version leaves when it opens data a newer one saved) |
| `/mixing-eq` | `setEq` |
| `/mixing-compressor` | `setDynamics` |
| `/mixing-gate` | `setGate` |
| `/mixing-fx` | `setFx` |
| `/mixing-sends` | `setSends` |
| `/mixing-busses` | `setBuses` |
| `/mixing-channels` | `setChannels` |
| `/mixing-input` | `setInput` |
| `/mixing-main` | `setMain` |
| `osc_get_meters`, `/osc-meters` | `getMeters` |
| `osc_get_levels` | `getLevels` |
| `osc_get_rta` | `getRta` |
| `osc_start_rta_recording` | `startRtaRecording` |
| `osc_stop_rta_recording` | `stopRtaRecording` |
| `osc_generate_spectrogram` | `describeRecording` (text) |
| `osc_generate_spectrogram_png` | `latestSpectrogram` (PNG; MCP image content in area 4) |

Every one is also a registered tool (`defineTool` in `tools/<folder>/`, collected in `mcp/mixingToolGroups.ts`), served over MCP and at `POST /api/mixing/tools/{name}`. The Changes area's (CH-280): `tools/changes/` (osc_diff_changes, osc_list_sessions, osc_list_markers, osc_read_session; osc_list_changes and osc_undo_change are in `tools/console/`), `tools/scenes/` (the 5 snapshot and 9 osc_backup_* tools) and `tools/appData/` (data_backup_*, app_data_backup_*). Reads need `mixing.view`; taking, renaming, diffing against the console, exporting, restoring, pushing, importing and deleting `mixing.control`; restoring or importing Church Hub's data, its backup settings and dismissing the data notice an administrator in the app (`requireAdmin`), never an agent. Files are found and named by id (`downloads/Sunday.scn`) in the person's folders (`utils/findUserFiles.ts`; `CHURCH_HUB_USER_HOME` stands in for the home folder in e2e), never by a path the caller gives.

## Mixers: the console and the virtual mixers (`mixers/`)

Church Hub mixes on two kinds of mixer, and every change, proposal and tool result says which (`MixerRef { kind, id }`, `MixerTag` adds its name):

- **The console** (`kind: console`, id: the saved console's id): the desk in the room, changed over OSC. Several can be saved (Settings › Consoles); one is connected at a time, and it is where a change goes when none is named (`activeMixer`). Each practice console keeps its own scene (`practice`, `practice-2`, …), so a second one is a second mixer.
- **A virtual mixer** (`kind: virtual`): Church Hub's own mix of this computer's sound inputs: a microphone, a line in, a sound card, the connected console over USB. One is there from the start (id `virtual`), the console's or none; more are made from the inputs chosen (`mixer_create`, `mixers/virtual/createVirtualMixer.ts`; what can go in: `mixer_inputs`, `mixers/inputs/`). They are saved in app_settings (`mixing_virtual_mixers`: the list and which one plays), each one's mix beside it (`readBroadcast(id)`), and never synced: their cards are this computer's. Many are saved, one plays: switching another one on switches the first off and takes over where its sound went, as one change group. Until one is switched on, nothing opens a sound card or uses the processor. Host FX belongs to the ready-made one: its insert slots return into the console and change what the room hears; its feed plugins are heard on the stream only.

`mixing_changes.mixer_kind`/`mixer_id` log where each change went; `applyTracked` refuses a change named for another console (`resolveMixer`) or for a virtual mixer (its settings have their own tools), and an undo refuses one made on a console that isn't connected now (`other_mixer`). Locks need no mixer: they are cleared when the console disconnects.

<<<<<<< HEAD
**The mixers themselves** are in Changes too (`mixers/changes/`): one added, renamed, moved to another address or room, removed. Undoing an added one removes it (asked again, with `force`, where it was changed since), undoing a removal brings it back whole under its id. An agent takes no mixer away that is on air, by removing it or by an undo.

**Configurations** are a mixer's saved bases ("Sunday service", "Youth evening"). A console's is a whole scene in `mixing_scenes` (kind `configuration`), reusing the snapshot's read, diff and restore; a virtual mixer's is its settings by section in `mixing_virtual_configs` (`mixer_id`: whose) (`virtual/virtualSections.ts`: Host FX chains, and the broadcast mix's setup without its output, which stays this computer's). Switching previews what differs (`dryRun`), then writes it as one change group, "Switched to <name>" (`configuration:<name>`), undone as one. The configuration each mixer is on and when (`mixing_mixer_configs` in app_settings) gives its `editedSince`: the changes people made on it since (operator, console, ai; not the layers' automation), which the picker shows as "edited" with Save and Back to it. The OBS scene and song layers (`follow/`) go on top of the configuration, live changes on top of those. The console's own 64 snapshot slots are its memory (CH-323); one can be saved as a configuration. A configuration saved, renamed, deleted or switched to pings `mixing_changed` `mixers`.
=======
**Configurations** are a mixer's saved bases ("Sunday service", "Youth evening"). A console's is a whole scene in `mixing_scenes` (kind `configuration`), reusing the snapshot's read, diff and restore; the virtual mixer's is its settings by section in `mixing_virtual_configs` (`virtual/virtualSections.ts`: Host FX chains, and the broadcast mix's setup without its output, which stays this computer's). Switching previews what differs (`dryRun`), then writes it as one change group, "Switched to <name>" (`configuration:<name>`), undone as one. The configuration each mixer is on and when (`mixing_mixer_configs` in app_settings) gives its `editedSince`: the changes people made on it since (operator, console, ai; not the layers' automation), which the picker shows as "edited" with Save and Back to it. Every mixer also has a **default** configuration (id 0), listed first and never renamed, deleted or saved over: it is what the mixer is on until a saved one is used, and after the one it was on is deleted. It keeps itself: a mixer that leaves it (a switch or a save) is first kept in it as it is then, a console's as a scene of kind `default`, the virtual mixer's in the setting `mixing_virtual_default_configs`. Nothing is read or written for it at start. The OBS scene and song layers (`follow/`) go on top of the configuration, live changes on top of those. The console's own 64 snapshot slots are its memory (CH-323); one can be saved as a configuration. A configuration saved, renamed, deleted or switched to pings `mixing_changed` `mixers`.
>>>>>>> a6e1caee8ddd14763ac59fd2d53f2217136b4302

## Connection

A heartbeat asks `/info` every 3 s; two misses in a row make it `reconnecting` (writes refused, 409), and the next answer reads every strip again before `connected`: nothing queued while away is replayed. A console that never answered at connect stays `reconnecting` until disconnected.

## The default mix and its overrides (`follow/`)

A **mix layer** holds only the values it sets (`MixValue[]`), in `mix_layers` (this computer's, never synced): the `default` mix, and overrides per `scene` and per `song` (its id). A scene is one of Church Hub's own scenes (`obs_scenes`, made in the app or found in OBS), keyed by its `obsSceneName`: unique and never renamed (only its display name is), and the name OBS reports. Scenes work without OBS: switching one in Church Hub (the Live Stream page, a shortcut, a program's scene item, scene automation) goes through `switchScene`, which sets the current scene whether or not OBS is connected; that is what following hears. Deleting a scene or a song never removes its override (that needs `mixing.control`): the layer stays, `orphaned: true` in `GET /api/mixing/mixes`, until someone removes it in Mixing; a scene created again under the same name uses it again. `affectsRoom` is true when a layer sets a channel's or the main mix's mute or fader.

- **Effective mix** = default ← scene ← song, merged by parameter (`mixValueKey`): the later layer wins. Another trigger (the kind of content on screen, for churches without OBS) would be one more scope in `LAYER_ORDER` and `momentKey`.
- **Leaving an override** (the user's rule, 2026-12-14: "go back to the default mix"): a value the default sets returns to the default's value; a value only an override set returns to what the console had before that override took it. So Sermon mutes the choir, Break has no rule, and the choir comes back as the default mix has it.
- **Following** (`followService`): when the scene changes (in Church Hub or in OBS, `obs/index.ts`), a song goes on or off the screen (`onPresentationStateBroadcast`; a new slide of the same song changes nothing), a mix is saved or removed, following resumes or the mixer connects, the console gets only what differs from the effective mix, as one group: `applyTracked({ source: 'automation', userRule: true, reason, groupId })`. Every layer is the user's own saved setting, so `userRule` lifts the protected-strip and 10 dB step checks (a saved song override may lower the preacher's channel); the rate limit still applies. Each value is written once, when its moment comes (its layer starts or stops setting it, or it is edited: `followedValues`): a control moved by hand in between stays where the hand left it, through every moment that doesn't change its value. After a disconnect, or following again, the console catches up whole. A value only an override sets is remembered as the console had it and written back once no layer sets it (`followBaseline`, forgotten on disconnect). Paused (`mixing_following` in app_settings): nothing is written.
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

Every write to the console goes through `applyTracked` (`changes/applyTracked.ts`), never `applyMix` directly: it is what logs the change and applies the safety limits. `POST /api/mixing/apply` is `applyTracked` with source `operator`.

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
- An entry (`MixChange`): `{ id, groupId, source, reason, change, before, after, status, skipReason, undoOf, undoneBy, user: { id, name } | null, at }`.
- Each applied and skipped change is a row of `mixing_changes` (`id`, `group_id`, `source`, `reason`, `param_key`, `value` (the MixValue asked for), `before_value`, `after_value`, `status` applied/skipped, `skip_reason`, `undo_of`, `user_id`, `user_name`, `created_at`; the newest 20 000 are kept), and `mixing_changed` goes out with `what: 'changes'`.
- A parameter's key, the same on every console: `mixValueKey(target, param)`, e.g. `channel:3:level`, `send:1:5:on`, `main:on`.

### What moves on the console

- `applyMix` announces each address it writes and confirms the value (`OwnWrites`, ported from osc-mcp's mixer-watcher): the console's echo of it is Church Hub's own. Any other report of a mix parameter (the desk, X32-Edit, X Air Edit, another app writing the practice mixer) is an outside change (`console/outsideChanges.ts`).
- Nothing is held from automation or an agent after a move by hand (CH-380). An automatic rule writes only at its own moment (see Following), and an agent when it is asked.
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
| `GET /api/mixing/safety` (the preacher's channel and the limits) | `mixing.view` |
| `PUT /api/mixing/safety` `{ preacherChannel }` | `mixing.setup` |
| `POST /api/mixing/test/apply-tracked` (test servers only, `CHURCH_HUB_TEST_MIXING_HOOKS=true`) | `mixing.control` |

`mixing_changed` also carries `what: 'changes'`.

## Host FX (`hostfx/`, CH-295)

Host FX are effects this computer runs on the console's USB audio. A **slot** holds a chain of up to 8 effects and the console routing that carries its audio out a USB send and back on a USB return.

- **Send:** a bus (X Air also an FX send) → a USB send → the effect → a USB return → a channel (X Air also the aux return or an FX return, stereo), which mixes it like any return. **Insert:** a channel's raw input → a USB send → the effect → the channel plays it instead of its input, before its EQ and fader.
- **X Air:** the USB send comes from the picker (`routing/pickUsbSend.ts`: one already carrying it, else an unnamed, silent one, never a named channel's or the preacher's unasked; `needsChoice` when none is free). The return strip's `rtnsrc` points at its USB return and `rtnsw` goes ON. **X32/M32:** the card's outputs and the input channels move in blocks of 8: the engine copies the block's other channels through (`engine.passthrough`), and a bus reaches the card through an output set (P16, XLR or aux outputs) patched to it, borrowing an output (with a warning) when none is free.
- **Planning** (`hostfx/plan/`) is pure: `planHostFxRouting(snapshot, request, slotId, context)` on the routing reader's snapshot (`routing/readRouting.ts`) plus the names and output sources it needs (`hostFxExtraAddresses`). It returns `changes`, `requires` (every value the slot depends on), `engine` (USB inputs, outputs, passthrough), `notes`, `warnings`, `conflicts` (another slot needs it otherwise), `occupied` (a channel in use: a person's confirmation) and the choices.
- **Writes** go through `applyTracked` as one group per apply (`operator` for a person, `ai` for an agent, whose changes the guard may skip: reported in `skipped`). Undoing the group puts the console back. `restore` keeps what the slot overwrote (the logged `before` values); applying a saved slot again keeps them. Removing writes them back as one group too, handing a value to another slot that still needs it.
- **Status** reads every `requires` address: `ok`, `lost` (with `differs` and `problems` in words: a scene load, a reboot) or `unknown` (not connected). "Review and re-apply" is plan, then apply.
- **Latency ping:** the return is muted and the slot's USB return looped back into its USB send (X Air: the send taps the return channel at IN; X32: the send's card block carries the card's own inputs) as one group, kept on the slot (`pingGroupId`) until it is undone, which always happens after the engine's `fx.ping`, even on an error.
- **Storage:** `mixing_hostfx_slots` (db/schema/mixing.ts), per saved console: request, requires, engine, restore, notes, groupId, pingGroupId, chain. `mixing_changed` with `what: 'hostfx'` goes to the Mixing pages on screen only.
- **The audio engine** (`hostfx/engine/callEngine.ts`): the `fx.*` actions of the audio process's `fx` module (`church-hub-audio`, docs/audio-process.md), through the shared client (`audio/audioSidecarClient.ts`), which starts it on demand and closes it once no stream is open and no slot waits; its `fx.*` events come through `onAudioEvent` (`hostfx/engine/watchEngineEvents.ts`). `fx.ping` answers when its capture is back, without holding up other requests. e2e servers (`CHURCH_HUB_TEST_FAKE_AUDIO=true`) use an in-process fake whose ping answers 4.1 ms. The engine's actions and events are listed in `app/tauri/crates/hostfx/src/commands.rs`.
- **Effects** (`hostfx/chain/`): a routed slot's chain, `[{ id, effect, bypass, params, state }]`, stored in its row and sent whole with `fx.upsertSlot` whenever it changes (the engine changes what changed in place, smoothed); a slot with no effects is removed from the engine, so the engine runs only while a slot has effects. Applying a slot again re-sends its chain on its new USB channels; removing its routing stops it. As a console connects (at start-up, chosen, or back after it was lost) its chains run again and another console's stop, on the card its settings choose (`runSlotsOnConnect`, `runConsoleSlots`). Built-in effects' values (a preset is its values plus the defaults) are computed and kept here; an installed plug-in's settings live in the plug-in, and its state comes back through `fx.pluginState` events into the chain (`keepPluginState`). Effect changes are not console values, so they stay out of the change log: `applyTracked` writes through `applyMix` to the console and undo writes the console's `before` value back, neither of which reaches the engine. A song recall (`song_recall_host_fx`) keeps the chains it replaced instead (in memory, the last 20): calling it with `undo: undoId` sets them back. While installed plug-ins are off, the engine gets each chain without them (`engineSlotOf`; the rest runs, `host_fx_slots` lists them in `pluginsOff`), and turning the switch over runs the console's slots again. Edits of one slot (chain edits, a plug-in's saved state, a recall, its routing) run one after another in the slot's turn (`locks/inSlotTurn`); routing applies, removes and pings, and monitor applies and releases, run in the console's routing turn (`locks/inRoutingTurn`), the outermost lock, so claims are checked as they are then. When the audio process dies while slots run, the connected console's slots run again after 1 s, 2 s, 4 s… (at most 30 s apart, 8 tries, then it says it gave up; `engine/recoverEngine`, shown as `engine.recovery`).
- **Catalog** (`hostfx/catalog/effects.json`): `fx.effects` generated from the Rust effects (`HOSTFX_CATALOG_UPDATE=1 cargo test -p church-hub-hostfx --lib the_servers_catalog_json_is_current`, which fails while it is stale; biome leaves it alone). Listing and finding effects never starts the engine.
- **Installed plug-ins** (`hostfx/plugins/`): VST3/CLAP, each in its own `church-hub-plugin-host` process. Off until an administrator allows them (`host_fx_settings`, app_settings `mixing_hostfx`); scanned only when an administrator asks (`host_fx_plugins rescan`, which waits for `fx.scanDone`), never at start.
- **Voice isolator** (`hostfx/voiceIsolator/`): Inworld's model and ONNX Runtime are not bundled: an administrator downloads them (`host_fx_voice_isolator install`) into `<data>/mixing/hostfx/voice-isolator`, each checked against its pinned SHA-256; the engine gets their paths with `fx.configure` as it starts. e2e servers write empty stand-ins instead.
- **Songs** (`hostfx/songs/`): `mixing_song_hostfx`, keyed by the library song's id (`String(songId)`), keeps each chosen slot's chain; recalling it sets the chains back. The current song is the service moment's (`follow/serviceMoment.ts`).
- **Meters**: a page watching the `hostfx` meter set gets the slots' `hostfx:<slot>:in` / `:out` levels and `hostfx:<slot>:<effect>` gain reduction in `mixing_meters`; the engine sends them (`fx.meters`) only while someone watches and a slot runs.

| Tool (REST: `POST /api/mixing/tools/{name}`) | Permission |
| --- | --- |
| `host_fx_routing_plan` | `mixing.view` |
| `host_fx_routing_status` | `mixing.view` |
| `host_fx_routing_apply` (`confirm` is an agent's: a person picks the channel themselves) | `mixing.setup` |
| `host_fx_routing_remove` | `mixing.setup` |
| `host_fx_ping_routing` (`plan`, `run`, `restore`) | `mixing.setup` |
| `host_fx_effects`, `host_fx_find`, `host_fx_slots`, `host_fx_params`, `host_fx_presets` | `mixing.view` |
| `host_fx_add`, `host_fx_set`, `host_fx_remove`, `host_fx_preset_save`, `host_fx_editor` | `mixing.control` |
| `song_save_host_fx`, `song_recall_host_fx` | `mixing.control` |
| `host_fx_plugins` (`rescan`, `force`, `unblock`: an administrator's, once plug-ins are allowed) | `mixing.view` |
| `host_fx_settings` (turning `pluginsAllowed` on: an administrator; off: `mixing.setup`) | `mixing.view` |
| `host_fx_voice_isolator` (`install`: an administrator) | `mixing.view` |

## The broadcast mix (`broadcast/`, CH-299)

The livestream's own mix, made by the audio process from the console's USB inputs and heard only on the stream ([docs/broadcast-mix.md](../../../../../../docs/broadcast-mix.md)). It lives on the virtual mixer that plays: `applyBroadcastTracked` logs each write with the value it replaced, guards the assistant's and automation's writes while on air (`guardBroadcast`), and commits a new setup (checked by the audio process's own rules) and a live state together, in one turn at a time (`inBroadcastTurn`). `undoChanges` and `restoreMoment` hand its changes to `undoBroadcastChanges` and `restoreBroadcastMoment`. Channels that follow the console are kept up to date from the console's own value events (`follow/consoleFollow.ts`); its output goes to OBS as a Media Source (`output/ensureObsFeeds.ts`) or to the relay (`output/relayBroadcastArgs.ts`).

## The Changes view: snapshots, backups, locators and watching (CH-280)

- **Scenes** (`scenes/`, `mixing_scenes`): a snapshot (taken, captured, imported) or a console backup (on connect, on demand) is the console's whole `.scn` (`driver.getSnapshotScn()`), one row: `kind`, `origin` (`manual`, `capture`, `connect`, `import`), `console_id` (the saved console), `family` (`x32`, `xair`), `name` (empty: the app names it by when), `scn`, `node_count`, `hash`. Rows in the database, so Church Hub's own backups carry them (their contents count `mixingSnapshots`, `mixingBackups`, `mixingChanges`); there is no second backup system.
- **Restore** (`restoreScene`): what differs from now (`diffLines`: the scene diff by the log's own names, `MixDiffEntry`), all of it or chosen strips and sections, written through `applyTracked` as one group with reason `restore:<name>`. The safety rules apply by source, and one group undo puts it back: no confirmation. Fields the console can't take as they are (read-only, confirm-only) are left alone.
- **Connect backup** (`backupOnConnect`): each time a saved console connects, a backup, unless it is the same as its newest (`hash`); what changed since that one is logged as the console's own changes (reason `while_away`, at most 500). The newest 20 connect backups per console are kept.
- **Files**: `sceneFileText` (one `#church-hub {json}` header line, then the lines) and `parseSceneFile` (Church Hub's own or a console's `.scn`; at least 20 nodes, half known to the family's layout). `exportSceneFile` writes into `~/Documents/Church Hub/Mixing`, never over a file; `listSceneFiles` looks there, in Downloads, Desktop, Documents and the home folder; `importSceneFile` reads only a path it found. Over HTTP a file is downloaded (`GET …/file`) and uploaded as text (`POST /api/mixing/scenes/import`).
- **Locators** (`locators/`, `mixing_locators`): a name, a moment and a note. One put while a recording runs keeps where it is in it (`recording_id`, `recording_at_ms`), and `listRecordingNotes` lists it among that recording's notes (`marker`), so there is one note, edited in either place; agents read them with `osc_list_markers` too. `restoreMoment(at)` writes every parameter changed since back to where it was (the first change's `before`), as one group with reason `moment:<at>`.
- **The log's diffs** (`netChanges`): per parameter, before the first → after the last change within a filter, with how many it took; those that ended where they began are left out.
- **Watching** (`changes/watch/`, CH-259): the console's own moves are logged and streamed only while someone watches: a page with the Changes view open (`mixing_watch` `{ on }` on the socket) or a lease (`holdWatchLease`, `POST /api/mixing/watch`, at most an hour). When watching stops, the scene is kept as a baseline; when it resumes, what changed meanwhile (less what Church Hub wrote itself) is logged at once (reason `while_away`).

| Route | Permission |
| --- | --- |
| `GET /api/mixing/changes?source&target&since&until&group&ids` (filters, with `limit`, `before`) | `mixing.view` |
| `GET /api/mixing/changes/diff?…` (the same filters) → `MixDiffEntry[]` | `mixing.view` |
| `POST /api/mixing/changes/moment` `{ at }` | `mixing.control` |
| `GET /api/mixing/scenes?kind&consoleId`, `GET /api/mixing/scenes/{id}`, `GET …/{id}/diff?against=now\|{id}`, `GET …/{id}/file` | `mixing.view` |
| `POST /api/mixing/scenes` `{ kind?, name?, capture? }`, `POST /api/mixing/scenes/import` `{ text, fileName?, name?, kind?, consoleId? }`, `PUT …/{id}` `{ name }`, `DELETE …/{id}`, `POST …/{id}/restore` `{ strips?, categories?, dryRun? }` | `mixing.control` |
| `GET /api/mixing/locators`; `POST` `{ name?, note?, at? }`, `PUT …/{id}`, `DELETE …/{id}` | `mixing.view`; `mixing.control` |
| `GET /api/mixing/watch`, `POST /api/mixing/watch` `{ holder, seconds }` | `mixing.view` |

`mixing_changed` also carries `what: 'scenes'` and `what: 'locators'`.
