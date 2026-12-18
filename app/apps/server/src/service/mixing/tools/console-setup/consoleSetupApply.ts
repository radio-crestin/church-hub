import { z } from 'zod'

import { setupIdField } from './setupInputs'
import { applySetup, requestSetupApproval } from '../../console-setup'
import { defineTool } from '../../mcp/defineTool'

export const consoleSetupApplyTool = defineTool({
  name: 'console_setup_apply',
  description:
    "Ask for a planned console setup to be applied. An agent never writes it: the setup waits for the user's approval (status awaiting-approval), and the user reviews the diff and applies it in Mixing › Settings › Console setup. Tell the user it is waiting there. When a person applies it, the scene nodes it touches are read and kept first (the backup undo restores), only the parameters that differ are written, in one change group, and read back; then the stage's mics follow their channels and the performers it names are saved. Undo with console_setup_undo.",
  input: z.object({ setupId: setupIdField }),
  permission: 'mixing.control',
  run: async ({ setupId }, caller) => {
    if (caller.kind === 'agent')
      return requestSetupApproval(setupId, caller.agent ?? 'agent')
    return applySetup(setupId, caller.userId)
  },
})
