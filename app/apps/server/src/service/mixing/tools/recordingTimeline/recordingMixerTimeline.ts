import { z } from 'zod'

import { recordingIdArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { getRecording } from '../../recordings/getRecording'
import { recordingTimeline } from '../../recordings/timeline/recordingTimeline'
import { timelineDigest } from '../../recordings/timeline/timelineDigest'

export const recordingMixerTimelineTool = defineTool({
  name: 'recording_mixer_timeline',
  description:
    'How the console was set while a recording ran: each named strip at the start (fader, pan, gate, comp, EQ, low cut), ' +
    'every parameter change at its time ("2:14.0 Ch 5 (Vocal) Comp Threshold -18 dB → -24 dB (console)"; source console = ' +
    'the desk, X32-Edit, X Air Edit or a phone; operator, automation, undo or ai = Church Hub, with who and why) and a ' +
    'summary per parameter (first → last value, how many times). Relate it to recording_analyze or recording_spectrogram ' +
    'at the same moments. fromMs/toMs: only that stretch. format "data": the changes as objects (t, address, name, old, new, source…).',
  input: z.object({
    recordingId: recordingIdArg,
    fromMs: z.number().min(0).optional(),
    toMs: z.number().min(0).optional(),
    format: z.enum(['text', 'data']).default('text'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ recordingId, fromMs, toMs, format }) => {
    if (format === 'data') return recordingTimeline(recordingId)
    getRecording(recordingId)
    return (
      timelineDigest(recordingId, { fromMs, toMs }) ?? {
        recordingId,
        captured: false,
        message:
          "This recording has no mixer state (an import, or the console couldn't be read when it started).",
      }
    )
  },
})
