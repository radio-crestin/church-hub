# @church-hub/mixer-osc

The console core of AI Mixing (osc-mcp), vendored for Church Hub's Mixing: OSC over `node:dgram`, the X32/M32, X Air and practice (mock) drivers, the `.scn` scene model and diff, and an XR18 emulator for the e2e tests. Pure TypeScript with no native modules, so it compiles into the Bun sidecar on every target as is.

## Source and license

- Copied from osc-mcp commit `0f1343b972d662996dda1d78cdc4054eeaffdbe5` (branch `chore/mit-console-core`, osc-mcp PR #54).
- These files are under the MIT License, Copyright (c) 2026 Iosif Nicolae: each starts with `SPDX-License-Identifier: MIT`, and osc-mcp's `LICENSE-MIT` holds the text. The rest of osc-mcp stays GPL-3.0 and is not copied here.

| Here | In osc-mcp |
| --- | --- |
| `src/osc/*` | `src/osc/*` |
| `src/device/{device-driver,device-state,meter-state,rta-state,write-guard}.ts` | the same |
| `src/drivers/{x32,xair,mock,shared}/*`, `src/drivers/solo-switches.ts` | the same (not the broadcast driver) |
| `src/scene/{scn-format,scene-schema,scene-diff}.ts` | the same (the other scene files are not needed yet) |
| `src/testing/{xr18-emulator,fake-xr18}.ts` | `tests/helpers/` |

Church Hub's own files, standing in for osc-mcp modules the core imports:

- `src/logger.ts`: silent until the app calls `setMixerOscLogger` (the server passes its mixing logger).
- `src/device/workdir.ts`: `setWorkdir(dir)`; the practice mixer keeps its scene in `<dir>/mock/<name>.scn`.
- `src/playbooks/files.ts`: only `writeAtomic`.
- `src/index.ts`, `src/testing/index.ts`: what the server and the e2e specs import.

## Local patches

None changes what the code does:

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
