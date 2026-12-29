import { diffScenes, getSceneSchema } from '@church-hub/mixer-osc'

import { reloadedModels } from './reloadedModels'
import type { MixDiffEntry, SceneFamily } from './types'
import { mixParamOfAddress } from '../console/mixParamOfAddress'
import { mixScope } from '../console/mixScope'
import { modelBlocks } from '../console/modelBlocks'
import { fromConsoleValue } from '../console/paramValue'
import { valueOfToken } from '../console/valueOfToken'
import { sceneReader } from '../console-setup/mixer/sceneReader'

/**
 * The parameters that differ between two scenes (`before` → `after`), by the
 * change log's names, each setup one marked with its kind; fields the scene
 * layout doesn't describe (padding, unknown nodes), fields only one scene
 * has, and the console's own state (`/-stat`, `/-prefs`) are left out.
 */
export function diffLines(
  before: string[],
  after: string[],
  family: SceneFamily,
): MixDiffEntry[] {
  const schema = getSceneSchema(family)
  const fxBefore = family === 'xair' ? sceneReader(before, 'xair') : null
  const fxAfter = family === 'xair' ? sceneReader(after, 'xair') : null
  const entries: MixDiffEntry[] = []
  const { reloaded, isReloaded } = reloadedModels(before, after, family)
  for (const field of diffScenes(reloaded, after, schema)) {
    // A field one scene lacks (an imported file holds only the sound, a read
    // cut short holds less) is unknown there, not a difference. A setting of a
    // model only the later one has loaded is: it comes with its model.
    if (field.newValue === null) continue
    if (field.oldValue === null && !isReloaded(field.address)) continue
    const meta = schema.meta(field.address)
    if (!meta) continue
    const scope = mixScope(field.address, family)
    if (scope === null) continue
    const value = (token: string) => {
      const read = valueOfToken(field.address, token, meta)
      // A model's choice is its word, which its placeholder in the catalogue isn't one of.
      return numbered && typeof read === 'string'
        ? read
        : fromConsoleValue(meta, read)
    }
    const numbered = modelBlocks(family).placeOf(field.address) !== null
    const fx = numbered ? field.address : null
    entries.push({
      ...mixParamOfAddress(field.address),
      address: field.address,
      before:
        field.oldValue === null
          ? null
          : ((fx && fxBefore?.(fx)) ?? value(field.oldValue)),
      after: (fx && fxAfter?.(fx)) ?? value(field.newValue),
      count: 1,
      ...(scope === 'sound' ? {} : { setup: scope }),
    })
  }
  return entries
}
