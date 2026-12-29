import { MixingInputError } from '../../console/mixingErrors'
import { parseTargetKey } from '../../parseTargetKey'
import type { StripTarget } from '../../types'

const STRIP_KINDS: ReadonlySet<string> = new Set<StripTarget['kind']>([
  'channel',
  'auxin',
  'fxreturn',
  'bus',
  'fxsend',
  'matrix',
  'extramain',
  'dca',
  'main',
])

/** A strip from its key (`channel:3`, `bus:1`, `main`); throws MixingInputError for a send, an effect or a preamp. */
export function stripTargetOf(key: string): StripTarget {
  const target = parseTargetKey(key)
  if (!STRIP_KINDS.has(target.kind)) {
    throw new MixingInputError(
      `${key} isn't a strip: give one like channel:3, bus:1 or main`,
    )
  }
  return target as StripTarget
}
