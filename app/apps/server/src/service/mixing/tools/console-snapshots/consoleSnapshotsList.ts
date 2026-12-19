import { z } from 'zod'

import { listConsoleSnapshots } from '../../console-snapshots/listConsoleSnapshots'
import { defineTool } from '../../mcp/defineTool'

export const consoleSnapshotsListTool = defineTool({
  name: 'console_snapshots_list',
  description:
    "The X Air's own 64 snapshots kept on the console (not Church Hub's snapshots): each slot's name (empty: nothing saved), its recall scope (59 + or -, console_snapshot_scope says the order), and the slot loaded last.",
  input: z.object({}),
  permission: 'mixing.view',
  run: () => listConsoleSnapshots(),
})
