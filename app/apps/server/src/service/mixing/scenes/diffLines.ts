import {
  diffScenes,
  getSceneSchema,
  scnTokenToHuman,
} from '@church-hub/mixer-osc'

import { mixScope } from '../console/mixScope'
import type { MixDiffEntry, SceneFamily } from './types'
import { mixParamOfAddress } from '../console/mixParamOfAddress'
import { fromConsoleValue } from '../console/paramValue'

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
    entries.push({
      ...mixParamOfAddress(field.address),
      address: field.address,
      before: value(field.oldValue),
      after: value(field.newValue),
      count: 1,
      ...(scope === 'sound' ? {} : { setup: scope }),
    })
  }
  return entries
}
