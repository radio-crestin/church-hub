import type { MixStrip, MixTarget } from '../types'

/** What a mix value on this strip sets. */
export function stripTarget(strip: MixStrip): MixTarget {
  return strip.kind === 'main'
    ? { kind: 'main' }
    : { kind: strip.kind, number: strip.number }
}
