import { z } from 'zod'

import { slotArg } from './slotArg'
import { deleteConsoleSnapshot } from '../../console-snapshots/deleteConsoleSnapshot'
import { defineTool } from '../../mcp/defineTool'

export const consoleSnapshotDeleteTool = defineTool({
  name: 'console_snapshot_delete',
  description:
    "Empties one of the X Air's own snapshot slots. It cannot be undone: ask the person first and pass confirmed: true.",
  input: z.object({
    slot: slotArg,
    confirmed: z
      .boolean()
      .describe('true once the person agreed to delete the snapshot'),
  }),
  permission: 'mixing.control',
  run: ({ slot, confirmed }) => deleteConsoleSnapshot(slot, confirmed),
})
