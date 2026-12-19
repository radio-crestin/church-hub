import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { ToolImage } from '../../mcp/types'
import { captureSpectrogram } from '../../mixAnalysis/captureSpectrogram'

export const audioSpectrogramTool = defineTool({
  name: 'audio_spectrogram',
  description:
    'A spectrogram picture (time × frequency, greyscale: white is loud, black is silence, the highest band on top) of one capture track (audio_capture), or a stretch of it: see a feedback ring as a steady line, hum, mud, a gate chopping. For a recording use recording_spectrogram. Returns the image; nothing is saved.',
  input: z.object({
    captureId: z.string(),
    track: z.number().int().min(1),
    fromS: z.number().min(0).optional(),
    toS: z.number().min(0).optional(),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ captureId, track, fromS, toS }, caller) => {
    const { png, label, rows, ...about } = await captureSpectrogram(
      captureId,
      track,
      fromS,
      toS,
      caller.signal,
    )
    return new ToolImage(
      png,
      JSON.stringify({
        track,
        label,
        ...about,
        lowestHz: rows.at(-1),
        highestHz: rows[0],
      }),
    )
  },
})
