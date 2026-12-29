import {
  ABSENT_TOKEN,
  getSceneSchema,
  parseScene,
  sceneToLines,
} from '@church-hub/mixer-osc'

import type { SceneFamily } from './types'
import { modelBlocks, modelResets } from '../console/modelBlocks'

/**
 * `before` with the settings of every block that holds another model in
 * `after` taken as unknown: loading the model sets them to its defaults, so
 * each one `after` has must be written, even one that reads the same. Only a
 * WING's scenes say which settings a model has; the others stay as they are.
 */
export function reloadedModels(
  before: string[],
  after: string[],
  family: SceneFamily,
): { reloaded: string[]; isReloaded: (address: string) => boolean } {
  const none = { reloaded: before, isReloaded: () => false }
  if (family !== 'wing') return none
  const schema = getSceneSchema(family)
  const [old, next] = [parseScene(before), parseScene(after)]
  const { holdsModel } = modelBlocks(family)
  const changed = new Set<string>()
  for (const [node, tokens] of next) {
    tokens.forEach((token, index) => {
      const address = schema.fieldAddress(node, index, tokens.length)
      if (!holdsModel(address) || old.get(node)?.[index] === token) return
      for (const own of modelResets(family, address)) changed.add(own)
    })
  }
  if (changed.size === 0) return none
  for (const address of changed) {
    const at = schema.locate(address)
    const tokens = at && old.get(at.node)
    if (at && tokens && at.index < tokens.length)
      tokens[at.index] = ABSENT_TOKEN
  }
  return {
    reloaded: sceneToLines(old),
    isReloaded: (address) => changed.has(address),
  }
}
