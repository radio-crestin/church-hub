import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { analyzeAudio } from '../../mixAnalysis/analyzeAudio'

export const audioAnalyzeTool = defineTool({
  name: 'audio_analyze',
  description:
    'Measure a capture (audio_capture) or a recording, per channel and between channels, in the audio process (Rust). ' +
    'Per track: peak, true peak (dBTP), RMS, crest, LUFS (integrated, loudest 3 s, range), the level while it plays, noise floor, share of the time it plays, clipping, a gate closing (closedShare, openings), the third-octave spectrum while it plays, ringing peaks (Hz, dB over the octave around, Q; feedbackRisk on narrow loud ones: notch them or lower that send) and build-ups (third-octave bands over the bands around: mud 200-500 Hz, boxiness, harshness 2-5 kHz). ' +
    'Between tracks: masking (bands where two play at once within 6 dB). Pairs: `delay` (GCC-PHAT: how much later b arrives than a, polarity, confidence; for two mics on one source) and `prepost` (one channel before and after its processing: gain, EQ curve, crest change, compression slope and ratio, share gated). ' +
    'A capture with a channel at two points is measured pre against post by itself. At most 120 s at once; startS/durationS pick a stretch.',
  input: z.object({
    captureId: z.string().optional().describe('From audio_capture'),
    recordingId: z
      .string()
      .optional()
      .describe('A recording instead (recording_list), finished or running'),
    tracks: z
      .array(z.number().int().min(1))
      .optional()
      .describe(
        "Only these tracks (a capture's numbers, a recording's USB numbers)",
      ),
    startS: z
      .number()
      .min(0)
      .optional()
      .describe('Seconds into the capture or recording'),
    durationS: z
      .number()
      .min(0.5)
      .max(120)
      .optional()
      .describe(
        'How long; the whole capture, or 30 s of a recording, when left out',
      ),
    pairs: z
      .array(
        z.object({
          a: z.number().int().min(1),
          b: z.number().int().min(1),
          kind: z.enum(['delay', 'prepost']),
        }),
      )
      .max(32)
      .optional(),
    masking: z.boolean().default(true),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: (input, caller) => analyzeAudio(input, caller.signal),
})
