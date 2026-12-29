import { ABSENT_TOKEN, getSceneSchema, parseScene } from '@church-hub/mixer-osc'

import type { ConsoleSession } from './consoleSession'
import { valueOfToken } from './valueOfToken'
import type { SceneFamily } from '../scenes/types'

/**
 * Remembers every value of a whole-scene read the session didn't know yet
 * (+48V, routing, the console's settings: none of them a strip shows), so a
 * move on the desk is logged with what it was before and Back to can put it
 * back. Values already known are newer than the read and stay.
 */
export function seedValues(
  session: ConsoleSession,
  lines: string[],
  family: SceneFamily,
): void {
  const schema = getSceneSchema(family)
  for (const [node, tokens] of parseScene(lines)) {
    tokens.forEach((token, index) => {
      const address = schema.fieldAddress(node, index, tokens.length)
      const meta = schema.meta(address)
      if (!meta || token === ABSENT_TOKEN || session.values.has(address)) return
      session.values.set(address, valueOfToken(address, token, meta))
    })
  }
}
