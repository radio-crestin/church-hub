import { z } from 'zod'

import { setupIdField } from './setupInputs'
import { applySetup, requestSetupApproval } from '../../console-setup'
import { defineTool } from '../../mcp/defineTool'
import { MAX_SCENE_NAME } from '../../scenes/types'

export const consoleSetupApplyTool = defineTool({
  name: 'console_setup_apply',
  description:
    "Ask for a planned console setup to be applied. An agent never writes it: the setup waits for the user's approval (status awaiting-approval), and the user reviews the diff and applies it in Mixing › Settings › Console setup. Tell the user it is waiting there. When a person applies it, the whole console is backed up first (\"Before console setup\", Mixing › Snapshots) and the scene nodes it touches are read and kept (what undo restores); when they moved since the plan it is refused (plan again). Only the parameters that differ are written, in one change group, without locking them from automation, and read back; then the stage's mics follow their channels, the performers it names are saved and, given sceneName, the console is saved as that snapshot; then the effects it planned on the computer (plan.hostFx) are added as Host FX slots (hostFx says which went on, and why one did not). Undo with console_setup_undo. Writing the console's setup (routing, +48V, its own settings and preferences) needs mixing.setup (403). Refused (409) while a recording or the playback runs on the console (stop it first), or when it would write routing one changed and has yet to put back (put it back or leave it as it is in Mixing › Recordings).",
  input: z.object({
    setupId: setupIdField,
    sceneName: z
      .string()
      .trim()
      .min(1)
      .max(MAX_SCENE_NAME)
      .optional()
      .describe(
        'Save the console, once set up, as a snapshot of this name, e.g. "Sunday band"',
      ),
  }),
  permission: 'mixing.control',
  run: async ({ setupId, sceneName }, caller) => {
    if (caller.kind === 'agent')
      return requestSetupApproval(setupId, caller.agent ?? 'agent')
    return applySetup(setupId, caller, sceneName)
  },
})
