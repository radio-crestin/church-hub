import {
  diffScenes,
  getSceneSchema,
  scnTokenToHuman,
} from '@church-hub/mixer-osc'

import type { MixDiffEntry, SceneFamily } from './types'
import { mixParamOfAddress } from '../console/mixParamOfAddress'
import { mixScope } from '../console/mixScope'
import { fromConsoleValue } from '../console/paramValue'
import { isFxParAddress } from '../console/xairFxParamDef'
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
  for (const field of diffScenes(before, after, schema)) {
    // A field one scene lacks (an imported file holds only the sound, a read
    // cut short holds less) is unknown there, not a difference.
    if (field.oldValue === null || field.newValue === null) continue
    const meta = schema.meta(field.address)
    if (!meta) continue
    const scope = mixScope(field.address, family)
    if (scope === null) continue
    const value = (token: string) =>
      fromConsoleValue(meta, scnTokenToHuman(token, meta))
    const fx = isFxParAddress(field.address) ? field.address : null
    entries.push({
      ...mixParamOfAddress(field.address),
      address: field.address,
      before: (fx && fxBefore?.(fx)) ?? value(field.oldValue),
      after: (fx && fxAfter?.(fx)) ?? value(field.newValue),
      count: 1,
      ...(scope === 'sound' ? {} : { setup: scope }),
    })
  }
  return entries
}
