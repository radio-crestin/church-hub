import { diffScenes, parseScene, type SceneSchema } from '@church-hub/mixer-osc'

import { displayValue } from './displayValue'
import { parameterName } from './parameterName'
import type { StateDifference } from './types'

/** Every parameter that differs between two scenes, named (by `b`'s strip names). */
export function diffStates(
  a: string[],
  b: string[],
  schema: SceneSchema,
): StateDifference[] {
  const names = parseScene(b)
  return diffScenes(a, b, schema).map((c) => ({
    address: c.address,
    name: parameterName(c.address, schema, names),
    a: c.oldValue,
    b: c.newValue,
    aDisplay: displayValue(c.oldValue, c.address, schema),
    bDisplay: displayValue(c.newValue, c.address, schema),
  }))
}
