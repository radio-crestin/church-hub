import { z } from 'zod'

import { listConsoleSnapshots } from '../../console-snapshots/listConsoleSnapshots'
import { defineTool } from '../../mcp/defineTool'

export const consoleSnapshotsListTool = defineTool({
  name: 'console_snapshots_list',
  description:
    "The X Air's own 64 snapshots kept on the console (not Church Hub's snapshots): each slot's name (empty: nothing saved), its recall scope (59 + or -, console_snapshot_scope says the order), and the slot loaded last. On a WING, the scenes of the show open on it (`show`), numbered in the show's order.",
  input: z.object({}),
  permission: 'mixing.view',
  run: () => listConsoleSnapshots(),
})
