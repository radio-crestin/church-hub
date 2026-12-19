import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { ToolImage } from '../../mcp/types'
import { latestSpectrogram } from '../latestSpectrogram'

export const oscGenerateSpectrogramPngTool = defineTool({
  name: 'osc_generate_spectrogram_png',
  description:
    'An analyser recording (the latest, or an older one by `recordingId`) as a greyscale PNG image: the spectrogram (frequency over time, the highest band on top), or the strips\' levels over time (`kind: "strips"`, a heat map of the strips that carried signal). White is loud, black is silence. Use after osc_stop_rta_recording.',
  input: z.object({
    recordingId: z
      .string()
      .min(1)
      .optional()
      .describe(
        "An older analyser recording: osc_stop_rta_recording's `id` (rec-…). The newest 20 are kept, across restarts. Default: the latest (AI Mixing's recordingPath)",
      ),
    kind: z
      .enum(['frequency', 'strips'])
      .default('frequency')
      .describe("frequency: the spectrogram; strips: each strip's level"),
    maxColumns: z
      .number()
      .int()
      .min(1)
      .default(300)
      .describe('At most this many time columns (default 300)'),
    cellWidth: z
      .number()
      .int()
      .min(1)
      .default(5)
      .describe('Width of each time column in pixels (default 5)'),
    cellHeight: z
      .number()
      .int()
      .min(1)
      .default(12)
      .describe('Height of each band or strip row in pixels (default 12)'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ recordingId, ...options }) => {
    const { png, ...about } = latestSpectrogram(options, recordingId)
    return new ToolImage(png, JSON.stringify(about))
  },
})
