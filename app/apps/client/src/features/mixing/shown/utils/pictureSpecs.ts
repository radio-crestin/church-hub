import { pictureSection } from './pictureSection'
import type { MixParamValue, MixTarget } from '../../types'
import { mixTargetKey } from '../../utils/mixValueKey'
import type { PictureSpec } from '../types'

interface PictureItem {
  /** The row it belongs to. */
  id: string
  target: MixTarget
  param: string
  /** Null or none: the console's value now (a proposal's). */
  before?: MixParamValue | null
  /** Null when it wasn't read: nothing to draw. */
  after: MixParamValue | null
}

/**
 * The controls to draw for rows of changes, by the row each opens from: the
 * first row of a block's section, with every value of that section the rows
 * change (a curve shows all its bands' changes at once). Rows come newest
 * first, as the Changes list has them.
 */
export function pictureSpecs(items: PictureItem[]): Map<string, PictureSpec> {
  const specs = new Map<string, PictureSpec>()
  const bySection = new Map<string, PictureSpec>()
  for (const item of items) {
    const { after } = item
    if (after === null) continue
    const section = pictureSection(item.target, item.param, after)
    if (!section) continue
    const key = `${mixTargetKey(item.target)}|${section}`
    const value = { param: item.param, before: item.before ?? undefined, after }
    const known = bySection.get(key)
    if (known) {
      // An older change of the same value (rows come newest first): its before is the first.
      const same = known.values.find((v) => v.param === item.param)
      if (same) same.before = item.before ?? undefined
      else known.values.push(value)
      continue
    }
    const spec = { target: item.target, section, values: [value] }
    bySection.set(key, spec)
    specs.set(item.id, spec)
  }
  return specs
}
