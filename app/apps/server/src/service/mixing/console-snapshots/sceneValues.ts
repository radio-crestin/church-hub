import {
  getSceneSchema,
  parseScene,
  scnTokenToHuman,
} from '@church-hub/mixer-osc'

import type { SceneFamily } from '../scenes/types'

/** Every field of a scene's lines by its OSC address, as the console reports it (`-6.0`, `ON`). */
export function sceneValues(
  lines: string[],
  family: SceneFamily,
): Map<string, string | number> {
  const schema = getSceneSchema(family)
  const values = new Map<string, string | number>()
  for (const [node, tokens] of parseScene(lines)) {
    tokens.forEach((token, index) => {
      const address = schema.fieldAddress(node, index, tokens.length)
      const meta = schema.meta(address)
      if (meta) values.set(address, scnTokenToHuman(token, meta))
    })
  }
  return values
}
