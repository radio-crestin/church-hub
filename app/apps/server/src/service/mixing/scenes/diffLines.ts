import {
  diffScenes,
  getSceneSchema,
  type ParameterType,
} from '@church-hub/mixer-osc'

import { differingNodes } from './differingNodes'
import { reloadedModels } from './reloadedModels'
import type { MixDiffEntry, SceneFamily } from './types'
import { mixParamOfAddress } from '../console/mixParamOfAddress'
import { mixScope } from '../console/mixScope'
import { modelBlocks } from '../console/modelBlocks'
import { namedSetting } from '../console/namedSetting'
import { fromConsoleValue } from '../console/paramValue'
import { valueOfToken } from '../console/valueOfToken'
import { type SceneRead, sceneReader } from '../console-setup/mixer/sceneReader'

/** Two numbers less than a step of their linear scale apart: one position of the control, said in full and rounded (a WING writes 13.6 as "14"). A real move is a whole step, but for its last digits. */
function withinStep(
  type: ParameterType,
  before: string | null,
  after: string | null,
): boolean {
  if (type.kind !== 'linf' || before === null || after === null) return false
  return Math.abs(Number(before) - Number(after)) < type.step * 0.9
}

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
  let readAfter: SceneRead | null = null
  const modelAfter = (address: string) => {
    readAfter ??= sceneReader(after, family)
    return readAfter(address)
  }
  const entries: MixDiffEntry[] = []
  const [old, next] =
    family === 'wing' ? differingNodes(before, after) : [before, after]
  const { reloaded, isReloaded } = reloadedModels(old, next, family)
  for (const field of diffScenes(reloaded, next, schema)) {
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
    const setting = numbered
      ? namedSetting(family, field.address, modelAfter)
      : undefined
    // A WING says a value to three digits or in full, and its scales are the document's until it has said its own.
    if (
      family === 'wing' &&
      !numbered &&
      withinStep(meta.type, field.oldValue, field.newValue)
    )
      continue
    entries.push({
      ...mixParamOfAddress(field.address),
      address: field.address,
      before:
        field.oldValue === null
          ? null
          : ((fx && fxBefore?.(fx)) ?? value(field.oldValue)),
      after: (fx && fxAfter?.(fx)) ?? value(field.newValue),
      count: 1,
      ...(setting && { setting }),
      ...(scope === 'sound' ? {} : { setup: scope }),
    })
  }
  return entries
}
