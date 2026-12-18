import { z } from 'zod'

import type { SoloLoop } from './types'
import { consoleLayout } from '../console/consoleLayout'
import { MixingInputError } from '../console/mixingErrors'
import type { ConsoleKind } from '../types'

export const soloLoopInput = z
  .object({
    channels: z
      .array(z.number().int().min(1))
      .min(1)
      .max(2)
      .describe('The 1 or 2 channels the Phones output is cabled into'),
    offsetDb: z
      .number()
      .optional()
      .describe("What the loop reads against the console's meter (dB)"),
    note: z.string().max(300).optional(),
  })
  .describe(
    "The console's solo loop: its Phones out cabled back into one or two of its inputs, so Listen hears what is soloed. Those channels are kept muted and in no mix. null removes it.",
  )

/** A solo loop as given, checked against this console's channels; throws MixingInputError otherwise. */
export function parseSoloLoop(kind: ConsoleKind, input: unknown): SoloLoop {
  const parsed = soloLoopInput.safeParse(input)
  if (!parsed.success) {
    throw new MixingInputError(
      '`soloLoop` is { channels: [1 or 2 channel numbers], offsetDb?, note? }',
    )
  }
  const max = consoleLayout(kind).counts.channel
  const channels = [...new Set(parsed.data.channels)].sort((a, b) => a - b)
  const outside = channels.find((ch) => ch > max)
  if (outside !== undefined) {
    throw new MixingInputError(`Ch ${outside} is not on this mixer (1-${max})`)
  }
  const note = parsed.data.note?.trim()
  return {
    channels,
    ...(parsed.data.offsetDb !== undefined && {
      offsetDb: parsed.data.offsetDb,
    }),
    ...(note && { note }),
  }
}
