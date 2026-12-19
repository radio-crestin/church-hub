import type { z } from 'zod'

import { paramsOf } from './paramsOf'
import { stripNameOf } from './stripNameOf'
import { MixingInputError } from '../../console/mixingErrors'
import type { geqSchema } from '../schemas/geq'
import type { ShownGeqUi } from '../types'

/** A graphic EQ's 31 bands; with `of`, the bus's or main's now (geq/*): shown as they are, or as the before of the agent's. */
export async function resolveGeq(
  ui: z.infer<typeof geqSchema>,
): Promise<ShownGeqUi> {
  const { of, label, bands, before } = ui
  if (!of) {
    return {
      type: 'geq',
      ...(label && { label }),
      bands: bands ?? [],
      ...(before && { before }),
    }
  }
  const params = await paramsOf(of)
  const now = [...params.values()]
    .filter((info) => info.param.startsWith('geq/'))
    .map((info) => (typeof info.value === 'number' ? info.value : 0))
  if (now.length !== 31) {
    throw new MixingInputError(
      `${of} has no graphic EQ to read: give the 31 bands instead`,
    )
  }
  const name = label ?? stripNameOf(of)
  return {
    type: 'geq',
    ...(name && { label: name }),
    bands: bands ?? now,
    ...(bands && { before: now }),
  }
}
