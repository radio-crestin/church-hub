import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { undoSyncApply } from '../../obs/run/undoSyncApply'

export const obsSyncUndoTool = defineTool({
  name: 'obs_sync_undo',
  description:
    "Put back the OBS sync settings Church Hub's last change replaced (a test's result or a profile applied): the mixer audio's sync offset and the cameras' Render Delay. " +
    'Undoing an undo redoes it. Returns the settings before and after.',
  input: z.object({}),
  permission: 'mixing.control',
  run: () => undoSyncApply(),
})
