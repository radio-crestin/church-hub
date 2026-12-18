import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { recordingPeaks } from '../../recordings/analysis/recordingPeaks'
import { recordingIdArg } from '../recordingTimeline/schemas'

export const recordingPeaksTool = defineTool({
  name: 'recording_peaks',
  description:
    "Each track's waveform as peak levels (0..1) in equal slices of the recording, by track number, for drawing it.",
  input: z.object({
    recordingId: recordingIdArg,
    bins: z.number().int().min(10).max(2000).default(400),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ recordingId, bins }, caller) =>
    recordingPeaks(recordingId, bins, caller.signal),
})
