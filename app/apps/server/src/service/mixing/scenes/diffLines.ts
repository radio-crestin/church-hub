import {
  diffScenes,
  getSceneSchema,
  scnTokenToHuman,
} from '@church-hub/mixer-osc'

import type { MixDiffEntry, SceneFamily } from './types'
import { mixParamOfAddress } from '../console/mixParamOfAddress'
import { fromConsoleValue } from '../console/paramValue'

/**
 * The parameters that differ between two scenes (`before` → `after`), by the
 * change log's names; fields the scene layout doesn't describe (padding,
 * unknown nodes) are left out.
 */
export function diffLines(
  before: string[],
  after: string[],
  family: SceneFamily,
): MixDiffEntry[] {
  const schema = getSceneSchema(family)
  const entries: MixDiffEntry[] = []
  for (const field of diffScenes(before, after, schema)) {
    const meta = schema.meta(field.address)
    if (!meta) continue
    const value = (token: string | null) =>
      token === null
        ? null
        : fromConsoleValue(meta, scnTokenToHuman(token, meta))
    entries.push({
      ...mixParamOfAddress(field.address),
      address: field.address,
      before: value(field.oldValue),
      after: value(field.newValue),
      count: 1,
    })
  }
  return entries
}
