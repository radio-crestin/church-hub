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
- `src/drivers/mock/{scene-store,file-scene-stores,memory-scene-stores}.ts`: where the mock (demo) mixer keeps its scene, passed to `new MockDriver(stores)`: `fileSceneStores(dir)` (`<dir>/<name>.scn`, the server) or `memorySceneStores()` (the browser's demo). They replace osc-mcp's `device/workdir.ts`.
- `src/playbooks/files.ts`: only `writeAtomic` (the file scene stores).
- `src/index.ts`, `src/testing/index.ts`: what the server and the e2e specs import (`validateValue` too: the server checks a saved setting's value against the console's parameter table before any console is connected).

## Ported from osc-mcp's change tracking

osc-mcp's `src/changes/*` (same commit, MIT) is tied to its JSONL change log, playbooks, backups and the watch lease between its server processes, so it is ported, not copied. Church Hub has one server per console and logs to SQLite (`service/mixing/changes` in the server):

- `src/changes/own-writes.ts`: `OwnWrites`, mixer-watcher's hints and written-value echoes, which tell the mixer's echo of our own writes from a change made on the console or in another app.
- `src/changes/knob-changes.ts`: `KnobChanges`, mixer-watcher's knob changes (`WRITE_MS`, `KNOB_MS`): a fader moved by hand is one change from its first value to its last, saved as it moves.
- Not ported: `change-log.ts`, `change-query.ts`, `change-tracker.ts` (the JSONL log, its queries and undo; the server has its own), `outside-notice.ts` (an MCP agent's notice) and `watch-lease.ts` (several processes per mixer).

## Local patches

- `src/drivers/mock/mock-driver.ts`: the scene comes from a `SceneStore` instead of a file under the workdir, `getInfo` names it `Demo X32` / `X32 (demo)`, and its timer's `unref` is optional (a browser's timers have none).
- `src/drivers/mock/mock-scene.ts`: the demo scene is a church's (channels, buses, DCAs, main), not a band's.

The rest change nothing the code does:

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
