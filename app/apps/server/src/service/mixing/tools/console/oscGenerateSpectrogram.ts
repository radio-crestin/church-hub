import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { describeRecording } from '../describeRecording'

export const oscGenerateSpectrogramTool = defineTool({
  name: 'osc_generate_spectrogram',
  description:
    "An analyser recording (the latest, or an older one by `recordingId`) in words you can analyse: each strip's average, peak, lowest and clipped moments, a text heat map over time, and the analyser per octave. Use after osc_stop_rta_recording.",
  input: z.object({
    recordingId: z
      .string()
      .min(1)
      .optional()
      .describe(
        "An older analyser recording: osc_stop_rta_recording's `id` (rec-…). The newest 20 are kept, across restarts. Default: the latest (AI Mixing's recordingPath)",
      ),
    maxColumns: z
      .number()
      .int()
      .min(1)
      .default(60)
      .describe('At most this many moments across (default 60)'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ maxColumns, recordingId }) =>
    describeRecording(maxColumns, recordingId),
})
