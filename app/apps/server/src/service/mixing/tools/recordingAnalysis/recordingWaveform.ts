import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { recordingWaveform } from '../../recordings/analysis/recordingWaveform'
import { recordingIdArg } from '../recordingTimeline/schemas'

export const recordingWaveformTool = defineTool({
  name: 'recording_waveform',
  description:
    "A finished recording's waveform as far as it is read, at once, for a page that draws it: `tracks` gives each track's peaks (0..1, in equal slices: 2000, or two a second for a long one) by track number, empty when its file is missing or damaged. While `reading`, more tracks come in the background (a long service takes minutes): the `waveform` event says when. `error` says why it couldn't be read. To wait for all the peaks instead, use recording_peaks.",
  input: z.object({ recordingId: recordingIdArg }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ recordingId }) => recordingWaveform(recordingId),
})
