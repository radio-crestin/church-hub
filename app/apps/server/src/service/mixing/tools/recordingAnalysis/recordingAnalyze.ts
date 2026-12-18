import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { analyzeRecording } from '../../recordings/analysis/analyzeRecording'
import { timelineDigest } from '../../recordings/timeline/timelineDigest'
import { recordingIdArg } from '../recordingTimeline/schemas'

export const recordingAnalyzeTool = defineTool({
  name: 'recording_analyze',
  description:
    "Analyse a recording's audio files: per track the peak, RMS, crest factor, clipping (and when it first clips), DC offset, " +
    'noise floor, how much of the time it plays, its loudest moment and its tone (octave bands, dominant frequency, ' +
    'centroid), with findings in words ("clips …: lower the gain", "low: …", "silent"), and its peak and 99th percentile over ' +
    'the loudest section. Also the sections with signal (at most 12, the longest, the loudest marked: loop one in playback) ' +
    'and the mix loudness over time. Optionally only a time range (fromMs/toMs) or some tracks. Every sample is read; ' +
    'finished recordings are cached. Works on a recording in progress too. mixer: how the console was set at the start and ' +
    'every change in the range at its time, to relate to what the tracks show.',
  input: z.object({
    recordingId: recordingIdArg,
    fromMs: z.number().min(0).optional(),
    toMs: z.number().min(0).optional(),
    tracks: z
      .array(z.number().int().min(1))
      .optional()
      .describe('Only report these tracks'),
    points: z
      .number()
      .int()
      .min(10)
      .max(600)
      .default(60)
      .describe('Steps in the loudness timeline'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ recordingId, fromMs, toMs, tracks, points }, caller) => ({
    ...(await analyzeRecording(
      recordingId,
      { fromMs, toMs, tracks, points },
      caller.signal,
    )),
    mixer: timelineDigest(recordingId, { fromMs, toMs }),
  }),
})
