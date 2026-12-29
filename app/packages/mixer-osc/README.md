# @church-hub/mixer-osc

The console core of AI Mixing (osc-mcp), vendored for Church Hub's Mixing: OSC over `node:dgram`, the X32/M32, X Air and practice (mock) drivers, the `.scn` scene model and diff, and an XR18 emulator for the e2e tests. Pure TypeScript with no native modules, so it compiles into the Bun sidecar on every target as is.

## Source and license

- Copied from osc-mcp commit `ae2f93ec426d80105a468aeed2078e5401c5dfaf` on main (osc-mcp PR #54).
- These files are under the MIT License, Copyright (c) 2026 Iosif Nicolae: each starts with `SPDX-License-Identifier: MIT`, and osc-mcp's `LICENSE-MIT` holds the text. The rest of osc-mcp stays GPL-3.0 and is not copied here.

| Here | In osc-mcp |
| --- | --- |
| `src/osc/*` | `src/osc/*` |
| `src/device/{device-driver,device-state,meter-state,rta-state,write-guard}.ts` | the same |
| `src/drivers/{x32,xair,mock,shared}/*`, `src/drivers/solo-switches.ts` | the same (not the broadcast driver) |
| `src/scene/{scn-format,scene-schema,scene-diff}.ts` | the same (the other scene files are not needed yet) |
| `src/testing/{xr18-emulator,fake-xr18}.ts` | `tests/helpers/` |
| `src/changes/{own-writes,knob-changes}.ts` | ported from `src/changes/mixer-watcher.ts` (below) |

Church Hub's own files, standing in for osc-mcp modules the core imports:

- `src/logger.ts`: silent until the app calls `setMixerOscLogger` (the server passes its mixing logger).
- `src/drivers/mock/{scene-store,file-scene-stores,memory-scene-stores}.ts`: where the practice mixer keeps its scene, passed to `new MockDriver(stores)`: `fileSceneStores(dir)` (`<dir>/<name>.scn`, the server and the e2e specs) or `memorySceneStores()` (the browser's demo). They replace osc-mcp's `device/workdir.ts`.
- `src/playbooks/files.ts`: only `writeAtomic` (the file scene stores).
- `src/index.ts`, `src/testing/index.ts`: what the server and the e2e specs import.

Church Hub's own, not osc-mcp's:

- `src/device/console-driver.ts`: `ConsoleDriver`, what every mixer's driver does; the app uses no other.
- `src/drivers/wing/*`: the Behringer WING (`docs/mixing-wing.md`): its parameters under Church Hub's names, OSC, its own protocol (`wing-native.ts`, `wing-live.ts`, `wing-meters.ts`), and the models it loads, learned from the mixer (`wing-definitions.ts`, `wing-models.ts`).
- `src/testing/wing/*`: a WING simulated from Behringer's document, whose tables are in `wing-protocol.json` and `channel-default.txt`, never from the driver's own idea of it.

## Ported from osc-mcp's change tracking

osc-mcp's `src/changes/*` (same commit, MIT) is tied to its JSONL change log, playbooks, backups and the watch lease between its server processes, so it is ported, not copied. Church Hub has one server per console and logs to SQLite (`service/mixing/changes` in the server):

- `src/changes/own-writes.ts`: `OwnWrites`, mixer-watcher's hints and written-value echoes, which tell the mixer's echo of our own writes from a change made on the console or in another app.
- `src/changes/knob-changes.ts`: `KnobChanges`, mixer-watcher's knob changes (`WRITE_MS`, `KNOB_MS`): a fader moved by hand is one change from its first value to its last, saved as it moves.
- Not ported: `change-log.ts`, `change-query.ts`, `change-tracker.ts` (the JSONL log, its queries and undo; the server has its own), `outside-notice.ts` (an MCP agent's notice) and `watch-lease.ts` (several processes per mixer).

## Local patches

For the WING:

- `src/osc/osc-client.ts`: `request` takes arguments, and `onMessage` says whether a message answered a request.
- `src/drivers/solo-switches.ts`, `src/scene/scene-schema.ts`: the WING's strips and its scene.
- `src/scene/{scn-format,scene-diff}.ts`: `ABSENT_TOKEN` (`~`), a setting the loaded model doesn't have.
- `src/drivers/xair/xair-fx.ts`: a parameter's `default` is optional.

None of the others changes what the code does:

- `src/osc/osc-client.ts`: `encodeOscMessage` and `decodeOscMessage` are exported (console discovery uses them).
- `src/testing/*`: imports point at `../` instead of `../../src/`.
- Non-null assertions (`!`) and tuple casts where Church Hub's `noUncheckedIndexedAccess` needs them, an unused import removed (`DYN_POS_VALUES` in x32-parameters.ts) and an unused parameter renamed (`_format` in x32-meters.ts).

## Updating from osc-mcp

Syncing is a deliberate step. To see what differs (our patches, or what osc-mcp changed):

```sh
bun app/packages/mixer-osc/scripts/diff-osc-mcp.ts ../osc-mcp            # against the pinned commit
bun app/packages/mixer-osc/scripts/diff-osc-mcp.ts ../osc-mcp origin/main
```

Copy the changed files, keep the patches above, update the commit here, then run the server's type check, the `mixing-*` e2e specs and `bun run smoke:sidecar` in `app/apps/server`.
