import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { ToolImage } from '../../mcp/types'
import { recordingSpectrogram } from '../../recordings/analysis/recordingSpectrogram'
import { recordingIdArg } from '../recordingTimeline/schemas'

export const recordingSpectrogramTool = defineTool({
  name: 'recording_spectrogram',
  description:
    'A spectrogram picture (time × frequency, greyscale: white is loud, black is silence, the highest band on top) of one ' +
    'track, or a time range of it: see a feedback ring, a hum, cymbal wash, a muddy low end. Returns the image and where ' +
    'it was saved.',
  input: z.object({
    recordingId: recordingIdArg,
    track: z.number().int().min(1).describe('Track number'),
    fromMs: z.number().min(0).optional(),
    toMs: z.number().min(0).optional(),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ recordingId, track, fromMs, toMs }, caller) => {
    const { png, pngPath, trackName, rows, ...about } =
      await recordingSpectrogram(
        recordingId,
        track,
        fromMs,
        toMs,
        caller.signal,
      )
    return new ToolImage(
      png,
      JSON.stringify({
        track,
        trackName,
        ...about,
        lowestHz: rows.at(-1),
        highestHz: rows[0],
        savedTo: pngPath,
      }),
    )
  },
})
