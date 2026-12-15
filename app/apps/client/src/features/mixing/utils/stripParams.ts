import { stripTarget } from './stripTarget'
import type { MixStrip, MixTarget, MixValue } from '../types'

/** The value sets something of this strip: the strip itself, or (for a channel) one of its sends. */
export function isOfStrip(strip: MixStrip, target: MixTarget): boolean {
  const own = stripTarget(strip)
  if (target.kind === 'send') {
    return own.kind === 'channel' && target.channel === own.number
  }
  if (target.kind !== own.kind) return false
  return (
    !('number' in own) || ('number' in target && target.number === own.number)
  )
}

/** A layer's values that set something of this strip. */
export const valuesOfStrip = (strip: MixStrip, values: MixValue[]) =>
  values.filter((value) => isOfStrip(strip, value.target))
