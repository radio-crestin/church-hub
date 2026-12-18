import { getSceneSchema, parseScene } from '@church-hub/mixer-osc'

import { displayValue } from './displayValue'
import { parameterName } from './parameterName'
import type { SceneFamily } from './types'

/** Every field of these scene lines in words: "Ch 5 (Vocal) EQ Band 2 Gain: +3 dB". */
export function stripFields(
  lines: string[],
  family: SceneFamily,
  names: Map<string, string[]>,
): string[] {
  const schema = getSceneSchema(family)
  return [...parseScene(lines)].flatMap(([node, values]) =>
    values.map((token, index) => {
      const address = schema.fieldAddress(node, index, values.length)
      return `${parameterName(address, schema, names)}: ${displayValue(token, address, schema)}`
    }),
  )
}
