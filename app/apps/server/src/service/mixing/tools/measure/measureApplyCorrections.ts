import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { applyCorrections } from '../../measure/corrections/applyCorrections'
import { BANDS } from '../../measure/corrections/correctionSteps'
import { measurementIdInput } from '../../measure/schemas'
import { roomIdInput } from '../../rooms/schemas'
import { reasonArg } from '../console/schemas'

export const measureApplyCorrectionsTool = defineTool({
  name: 'measure_apply_corrections',
  description:
    "Apply an analysed measurement's suggested corrections to the console, only after the user agreed to them: PEQ on each speaker's bus, matrix or main EQ (unused bands flattened), the level match on that mix's fader, and on an X32 the delay and polarity of the physical output feeding it. What the console can't do (X Air output delay and polarity, the shared main fader of one side) comes back as manual steps. Run it with dryRun first and show the user the plans. `override` sets a person's own values for a speaker (its EQ bands, gain, delay), each given field in place of the suggestion. corrections.json keeps what was set, with the override. Written as one change set in the change log (your name and reason, the safety rules apply; what they skipped comes back), kept for measure_undo_corrections. Afterwards re-measure with measure_speakers kind \"verification\" and compare.",
  input: z.object({
    roomId: roomIdInput,
    measurementId: measurementIdInput,
    speakerIds: z
      .array(z.string())
      .optional()
      .describe('The speakers to correct; default: every analysed speaker'),
    apply: z
      .object({
        eq: z.boolean().default(true).describe('The PEQ bands'),
        gain: z
          .boolean()
          .default(true)
          .describe("The level match on the mix's fader"),
        delay: z
          .boolean()
          .default(true)
          .describe('The alignment delay (X32 output)'),
        polarity: z
          .boolean()
          .default(true)
          .describe('The polarity (X32 output)'),
      })
      .default({ eq: true, gain: true, delay: true, polarity: true })
      .describe('Which suggestions to apply'),
    physicalOutputs: z
      .record(z.string(), z.number().int().min(1).max(16))
      .optional()
      .describe(
        "X32: speakerId → the output socket (1-16) feeding it, for delay and polarity; default: the speaker output's local socket",
      ),
    mainEqFrom: z
      .string()
      .optional()
      .describe(
        'Main L and R share one EQ: the speaker whose suggested EQ goes on it (needed when both sides are selected)',
      ),
    override: z
      .record(
        z.string(),
        z.object({
          peq: z
            .array(
              z.object({
                type: z.enum(['PEQ', 'LShv', 'HShv']),
                freqHz: z.number().min(20).max(20000),
                gainDb: z.number().min(-15).max(15),
                q: z.number().min(0.3).max(10),
              }),
            )
            .max(BANDS)
            .optional()
            .describe('The EQ bands to set instead of the suggested ones'),
          gainDb: z
            .number()
            .optional()
            .describe('The level change (dB) instead of the suggested one'),
          delayMs: z
            .number()
            .min(0)
            .optional()
            .describe('The alignment delay (ms) instead of the suggested one'),
        }),
      )
      .optional()
      .describe(
        "speakerId → a person's own values (e.g. the EQ points dragged in the Acoustics tab): each given field replaces that speaker's suggestion",
      ),
    dryRun: z
      .boolean()
      .default(false)
      .describe(
        'Only return the plans: what it would write, and the manual steps',
      ),
    userAgreed: z
      .boolean()
      .default(false)
      .describe(
        'Must be true to write: the user saw the suggested changes and agreed',
      ),
    reason: reasonArg,
  }),
  permission: 'mixing.control',
  run: ({ reason, ...input }, caller) =>
    applyCorrections(input, writerOf(caller, reason ?? null), caller),
})
