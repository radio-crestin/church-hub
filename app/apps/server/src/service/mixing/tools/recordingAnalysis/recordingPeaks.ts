import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { PEAK_BINS } from '../../recordings/analysis/finishedRecordingPeaks'
import { recordingPeaks } from '../../recordings/analysis/recordingPeaks'
import { recordingIdArg } from '../recordingTimeline/schemas'

export const recordingPeaksTool = defineTool({
  name: 'recording_peaks',
  description:
    "Each track's waveform as peak levels (0..1) in `bins` equal slices of the recording, by track number, for drawing it. A finished recording's audio is read once, at 2000 slices or more, and kept: any `bins` up to that comes from them at once, so ask for 2000 and draw at any width.",
  input: z.object({
    recordingId: recordingIdArg,
    bins: z.number().int().min(10).max(PEAK_BINS).default(400),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ recordingId, bins }, caller) =>
    recordingPeaks(recordingId, bins, caller.signal),
})
