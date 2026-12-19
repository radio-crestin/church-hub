import { z } from 'zod'

import { slotArg } from './slotArg'
import { saveConsoleSnapshot } from '../../console-snapshots/saveConsoleSnapshot'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'

export const consoleSnapshotSaveTool = defineTool({
  name: 'console_snapshot_save',
  description:
    "Saves the live mix into one of the X Air's own snapshot slots under a name, replacing what the slot held. The console keeps no copy of the old contents, so this cannot be undone: ask the person first and pass confirmed: true.",
  input: z.object({
    slot: slotArg,
    name: z.string().min(1).max(31),
    confirmed: z
      .boolean()
      .describe('true once the person agreed to replace what the slot holds'),
  }),
  permission: 'mixing.control',
  run: ({ slot, name, confirmed }, caller) =>
    saveConsoleSnapshot(slot, name, confirmed, writerOf(caller, null)),
})
