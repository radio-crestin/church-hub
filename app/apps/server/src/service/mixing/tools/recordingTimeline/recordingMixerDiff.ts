import { z } from 'zod'

import { categoriesArg, momentArg, recordingIdArg, stripsArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { diffRecordingStates } from '../../recordings/timeline/diffRecordingStates'

export const recordingMixerDiffTool = defineTool({
  name: 'recording_mixer_diff',
  description:
    "Compare the console's state in two recordings (or two moments of one): every parameter that differs, named, a → b. " +
    'By default both at their start: "what was set differently for this take?". Use "end" or a time to compare later states.',
  input: z.object({
    a: recordingIdArg,
    b: recordingIdArg,
    atA: momentArg.default('start'),
    atB: momentArg.default('start'),
    strips: stripsArg,
    categories: categoriesArg,
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ a, b, atA, atB, strips, categories }) =>
    diffRecordingStates(
      { recordingId: a, at: atA },
      { recordingId: b, at: atB },
      { strips, categories },
    ),
})
