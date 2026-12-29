import { z } from 'zod'

import { loadSlotArg } from './slotArg'
import { loadConsoleSnapshot } from '../../console-snapshots/loadConsoleSnapshot'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'

export const consoleSnapshotLoadTool = defineTool({
  name: 'console_snapshot_load',
  description:
    "Loads one of the X Air's own snapshots, or a scene of the show open on a WING: the console replaces the live mix (and its routing and settings, per the slot's scope). A backup of the live mix is kept first and what changed is logged as one group, so one Undo (osc_undo_change on any of its changes) puts the mix back. Ask the person before loading during a service.",
  input: z.object({ slot: loadSlotArg }),
  permission: 'mixing.setup',
  run: ({ slot }, caller) => loadConsoleSnapshot(slot, writerOf(caller, null)),
})
