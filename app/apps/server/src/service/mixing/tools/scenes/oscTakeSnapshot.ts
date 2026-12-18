import { z } from 'zod'

import { sceneNameArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { takeSnapshot } from '../takeSnapshot'

export const oscTakeSnapshotTool = defineTool({
  name: 'osc_take_snapshot',
  description:
    "Keep what the console holds now as a snapshot, shown in Mixing's browser pane and on the Changes view; returns it with its `id`. Restore it later with osc_restore_snapshot, compare it with osc_backup_diff. Settings the console didn't answer for are counted in `missing` and left alone by its restore.",
  input: z.object({ name: sceneNameArg }),
  permission: 'mixing.control',
  run: ({ name }) => takeSnapshot({ name }),
})
