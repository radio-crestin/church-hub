import { z } from 'zod'

import { categoriesArg, momentArg, recordingIdArg, stripsArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { recordingStateAt } from '../../recordings/timeline/recordingStateAt'

export const recordingMixerStateTool = defineTool({
  name: 'recording_mixer_state',
  description:
    "The console's whole state at a moment of a recording: its start state with every change up to then replayed. Returns " +
    'the named strips in a few lines, what differs from the start, the changes within 10 s of that moment, and with ' +
    'strips/categories every field of those. saveScn writes the state as a .scn (X32-Edit / X Air Edit) next to the recording.',
  input: z.object({
    recordingId: recordingIdArg,
    at: momentArg,
    strips: stripsArg,
    categories: categoriesArg,
    saveScn: z.boolean().default(false),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ recordingId, at, strips, categories, saveScn }) =>
    recordingStateAt(recordingId, at, { strips, categories, saveScn }),
})
