import { z } from 'zod'

import { categoriesArg, momentArg, recordingIdArg, stripsArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { requirePermission } from '../../mcp/requirePermission'
import { recordingStateAt } from '../../recordings/timeline/recordingStateAt'

export const recordingMixerStateTool = defineTool({
  name: 'recording_mixer_state',
  description:
    "The console's whole state at a moment of a recording: its start state with every change up to then replayed. Returns " +
    'the named strips in a few lines, what differs from the start, the changes within 10 s of that moment, and with ' +
    "strips/categories every field of those. scene: the state's .scn lines (X32-Edit / X Air Edit), nothing written; " +
    "saveScn writes them as a .scn file in the recording's folder (needs mixing.control).",
  input: z.object({
    recordingId: recordingIdArg,
    at: momentArg,
    strips: stripsArg,
    categories: categoriesArg,
    scene: z.boolean().default(false),
    saveScn: z.boolean().default(false),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ recordingId, at, strips, categories, scene, saveScn }, caller) => {
    if (saveScn) {
      requirePermission(caller, 'mixing.control', 'Saving a .scn file')
    }
    return recordingStateAt(recordingId, at, {
      strips,
      categories,
      scene,
      saveScn,
    })
  },
})
