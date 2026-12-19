import { z } from 'zod'

import { slotArg } from './slotArg'
import { renameConsoleSnapshot } from '../../console-snapshots/renameConsoleSnapshot'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'

export const consoleSnapshotRenameTool = defineTool({
  name: 'console_snapshot_rename',
  description:
    "Renames one of the X Air's own snapshot slots. Logged, so Undo puts the old name back.",
  input: z.object({ slot: slotArg, name: z.string().min(1).max(31) }),
  permission: 'mixing.control',
  run: ({ slot, name }, caller) =>
    renameConsoleSnapshot(slot, name, writerOf(caller, null)),
})
