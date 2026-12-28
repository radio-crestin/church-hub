import { z } from 'zod'

import { setupIdField } from './setupInputs'
import { undoSetup } from '../../console-setup'
import { defineTool } from '../../mcp/defineTool'

export const consoleSetupUndoTool = defineTool({
  name: 'console_setup_undo',
  description:
    'Put the console back as it was before a setup was applied: the Host FX the setup added on the computer are removed first (each puts back what it changed), then the whole console is backed up first ("Before undoing console setup", Snapshots in the Changes panel), then its change group is undone when none of its parameters moved since and it loaded no X Air effect, otherwise the values read just before applying are written back where the console differs (one change group, undoable from Mixer › Changes). The stage\'s mics go back to their channels, performers the setup created are removed (kept, off the stage, when notes or saved settings were written on them since) and changed ones are put back. When the console refuses a write, the setup stays applied with the stage and the performers as they are, and the error says so: undo again. Refused (409) while a recording or the playback runs on the console (stop it first), or when it would write routing one changed and has yet to put back (put it back or leave it as it is in Mixer › Recordings).',
  input: z.object({ setupId: setupIdField }),
  permission: 'mixing.control',
  run: ({ setupId }, caller) => undoSetup(setupId, caller),
})
