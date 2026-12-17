import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { describeRecording } from '../describeRecording'

export const oscGenerateSpectrogramTool = defineTool({
  name: 'osc_generate_spectrogram',
  description:
    "The latest analyser recording in words you can analyse: each strip's average, peak, lowest and clipped moments, a text heat map over time, and the analyser per octave. Use after osc_stop_rta_recording.",
  input: z.object({
    maxColumns: z
      .number()
      .int()
      .min(1)
      .default(60)
      .describe('At most this many moments across (default 60)'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ maxColumns }) => describeRecording(maxColumns),
})
