import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { requirePermission } from '../../mcp/requirePermission'
import { writerOf } from '../../mcp/writerOf'
import { alignTracks } from '../../recordings/align/alignTracks'
import { MAX_LAG_MS } from '../../recordings/align/types'
import { reasonArg } from '../console/schemas'
import { recordingIdArg } from '../recordingTimeline/schemas'

export const alignTracksTool = defineTool({
  name: 'align_tracks',
  description:
    'Polarity and time between two mics on one source (kick in/out, snare top/bottom, a close mic and an overhead, an amp mic and ' +
    'its DI), from a multitrack recording where that source plays alone: how many ms later one arrives, whether one is upside ' +
    "down, which channel to delay or flip (advice), and the plan: the console values that line them up (B's polarity, the " +
    "earlier channel's delay; X32 only for the delay) and what must be done by hand. Read in a worker from the files, so it is " +
    'allowed during a service. Record a few seconds with recording_start first (or use an existing recording). With apply and ' +
    "the user's agreement (userAgreed) the plan is written as one change set, undone from the change log.",
  input: z.object({
    recordingId: recordingIdArg,
    trackA: z.number().int().min(1),
    trackB: z.number().int().min(1),
    fromMs: z.number().min(0).default(0),
    toMs: z.number().min(0).optional().describe('Default: 5 s after fromMs'),
    maxLagMs: z.number().min(1).max(50).default(MAX_LAG_MS),
    apply: z
      .boolean()
      .default(false)
      .describe('Write the plan to the console (needs mixing.control)'),
    userAgreed: z
      .boolean()
      .default(false)
      .describe('Must be true with apply: the user saw the plan and agreed'),
    reason: reasonArg,
  }),
  permission: 'mixing.view',
  run: ({ reason, ...input }, caller) => {
    if (input.apply)
      requirePermission(caller, 'mixing.control', 'Applying an alignment')
    return alignTracks(input, writerOf(caller, reason ?? null), caller.signal)
  },
})
