import { humanToScnToken, type SceneSchema } from '@church-hub/mixer-osc'

import type { SceneFamily } from './types'
import { mixingLogger } from '../../logger'

/** A value as the console reports or takes it (dB, Hz, "ON") as its .scn token; null when the scene has no such field. */
export function valueToken(
  address: string,
  value: string | number,
  schema: SceneSchema,
  family: SceneFamily,
): string | null {
  const meta = schema.meta(address)
  if (!meta) return null
  // X Air effect parameters come in the effect's own units (1.38 s, 3075 Hz), not 0-100 %.
  if (
    family === 'xair' &&
    typeof value === 'number' &&
    /^\/fx\/\d\/par\/\d\d$/.test(address)
  ) {
    return String(value)
  }
  try {
    return humanToScnToken(value, meta)
  } catch (error) {
    mixingLogger.debug('A console value has no .scn token', {
      address,
      value,
      error: String(error),
    })
    return null
  }
}
