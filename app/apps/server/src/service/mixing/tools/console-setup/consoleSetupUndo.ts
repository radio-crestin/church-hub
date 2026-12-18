import { z } from 'zod'

import { setupIdField } from './setupInputs'
import { undoSetup } from '../../console-setup'
import { defineTool } from '../../mcp/defineTool'

export const consoleSetupUndoTool = defineTool({
  name: 'console_setup_undo',
  description:
    "Put the console back as it was before a setup was applied: its change group is undone when none of its parameters moved since, otherwise the values read just before applying are written back where the console differs (one change group, undoable from Mixing › Changes). The stage's mics go back to their channels, performers the setup created are removed (kept, off the stage, when notes or saved settings were written on them since) and changed ones are put back.",
  input: z.object({ setupId: setupIdField }),
  permission: 'mixing.control',
  run: ({ setupId }, caller) =>
    undoSetup(setupId, {
      userId: caller.userId,
      agent: caller.kind === 'agent' ? caller.agent : null,
    }),
})
