import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { mixValueInput } from '../../mcp/schemas'
import {
  MAX_SECONDS,
  simulateAudio,
} from '../../mixAnalysis/simulate/simulateAudio'

const POINTS = [
  'socket',
  'input',
  'pre-eq',
  'post-eq',
  'pre-fader',
  'post-fader',
] as const

export const audioSimulateTool = defineTool({
  name: 'audio_simulate',
  description:
    "Hear or measure a change before it is made: renders one channel's track of a capture (audio_capture) or a recording as the change would make it, changing nothing on any console. " +
    "Give a proposal (proposalId) or the changes themselves (as proposal_save takes them). The channel's values now on the connected X32 or X Air, with the changes laid over them, run in signal order: preamp gain, trim, low cut, gate, compressor (before the EQ when its position is PRE), EQ bands (type, frequency, gain, Q), compressor, fader. " +
    "Where the track was taken decides what is rendered: every stage it hasn't been through yet (a socket or input track: all of them) is rendered whole, as it will be set; a stage it has been through (a post-EQ track's EQ) only when it changes, as the difference: a gain's change, a changed EQ band taken out exactly and the new one put in, a higher low cut added. " +
    "The fader is always its change only, so the after keeps the capture's level. What can't be rendered is listed in `notSimulated` with why: a gate or compressor the track already went through, a lowered low cut there, ducking or a key from another channel, sends, pan, mute, effects, inserts, routing, other strips, Host FX. " +
    'An expander is rendered as a gate; the knee 0-5 as 0-10 dB; a compressor mix under 100 % at 100 %. ' +
    `The after is kept as a capture of its own (source simulated, one track, at most ${MAX_SECONDS} s): audio_analyze and audio_spectrogram it beside the source track to compare.`,
  input: z.object({
    captureId: z.string().optional().describe('From audio_capture'),
    recordingId: z
      .string()
      .optional()
      .describe('A recording instead (recording_list)'),
    track: z
      .number()
      .int()
      .min(1)
      .describe(
        "The channel's track: a capture's number, a recording's USB number",
      ),
    proposalId: z
      .string()
      .optional()
      .describe('The proposal to simulate (proposal_list)'),
    changes: z
      .array(mixValueInput)
      .min(1)
      .max(64)
      .optional()
      .describe('Or the changes to simulate, as proposal_save takes them'),
    point: z
      .enum(POINTS)
      .optional()
      .describe(
        "Where on the channel the track was taken, when its source doesn't say (an imported recording)",
      ),
    startS: z
      .number()
      .min(0)
      .optional()
      .describe('Seconds into the capture or recording'),
    seconds: z
      .number()
      .min(0.5)
      .max(MAX_SECONDS)
      .optional()
      .describe(
        `How long; ${MAX_SECONDS} s (or the whole capture) when left out`,
      ),
  }),
  permission: 'mixing.view',
  review: true,
  run: (input, caller) => simulateAudio(input, caller.signal),
})
