import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { getCapture } from '../../mixAnalysis/captures'
import { captureSource } from '../../mixcheck/captureSource'
import { runMixcheck } from '../../mixcheck/runMixcheck'

export const mixCheckTool = defineTool({
  name: 'mix_check',
  description:
    'What each channel needs, from how it sounds: Church Hub runs mixcheck (Python, librosa) on a capture (audio_capture) or a recording and returns, per track, its role (speech, vocal, instrument, drums, room, return), level (loud end, floor; empty mics), tone (mud, harshness, one EQ cut for a voice), gate, compressor and high-pass suggestions, how the console is set against them, and for each voice the instrument masking it most with the cut that helps. ' +
    'A capture with a channel at two points gives it twice, named with the point ([pre-eq], [post-fader]): before and after its processing. ' +
    'Suggestions are starting points for proposals (proposal_save, with the numbers as evidence), never writes. Needs python_env ready; a long recording takes a minute or two. Saves analysis-mixcheck.json next to the audio.',
  input: z.object({
    captureId: z.string().optional().describe('From audio_capture'),
    recordingId: z
      .string()
      .optional()
      .describe(
        'A recording instead (recording_list); `latest` when both are left out',
      ),
    tracks: z
      .array(z.union([z.string(), z.number().int().min(1)]))
      .max(64)
      .optional()
      .describe('Only these tracks: names, or console channel numbers'),
    startS: z.number().min(0).optional().describe('From this second'),
    endS: z.number().min(0).optional().describe('To this second'),
    seconds: z
      .number()
      .min(5)
      .max(600)
      .optional()
      .describe('Seconds analysed per track, where it plays (default 120)'),
    masking: z.boolean().default(true),
  }),
  permission: 'mixing.view',
  review: true,
  run: (input, caller) => {
    const capture = input.captureId ? getCapture(input.captureId) : null
    const window = capture
      ? {
          startS: capture.startS + (input.startS ?? 0),
          endS: capture.startS + (input.endS ?? capture.durationS),
        }
      : { startS: input.startS, endS: input.endS }
    return runMixcheck(
      {
        ...(capture
          ? { sourceFile: captureSource(capture) }
          : { recording: input.recordingId ?? 'latest' }),
        tracks: input.tracks,
        seconds: input.seconds,
        ...window,
        masking: input.masking,
      },
      caller,
    )
  },
})
