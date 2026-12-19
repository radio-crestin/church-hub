import type { z } from 'zod'

import { MixingInputError } from '../../console/mixingErrors'
import { readRingOut } from '../../ringout/store/readRingOuts'
import type { ringoutSchema } from '../schemas/ringout'
import type { ShownRingoutUi } from '../types'

/** Feedback and its notches; with a ringOutId, the notches that run put in. */
export function resolveRingout(
  ui: z.infer<typeof ringoutSchema>,
): ShownRingoutUi {
  const { ringOutId, label, notches, rings } = ui
  if (!ringOutId) {
    return { type: 'ringout', ...(label && { label }), notches, rings }
  }
  const run = readRingOut(ringOutId)
  if (!run) throw new MixingInputError(`No ring-out ${ringOutId}`)
  return {
    type: 'ringout',
    label: label ?? run.consoleName,
    notches:
      notches.length > 0
        ? notches
        : (run.result?.notches ?? []).map(({ hz, gainDb, q }) => ({
            hz,
            gainDb,
            q,
          })),
    rings,
  }
}
