import { mixTargetKey } from '../changes/mixValueKey'
import { MixingInputError } from '../console/mixingErrors'
import { parseTargetKey } from '../parseTargetKey'

const STRIPS = [
  'channel',
  'auxin',
  'fxreturn',
  'bus',
  'fxsend',
  'matrix',
  'extramain',
  'dca',
  'main',
]

/** A strip's key as Mixing writes it (`channel:3`, `bus:1`, `main`), checked. */
export function stripKey(key: string): string {
  const target = parseTargetKey(key.trim())
  if (!STRIPS.includes(target.kind)) {
    throw new MixingInputError(
      `"${key}" is not a strip: a note goes on channel:3, auxin:1, fxreturn:1, bus:2, fxsend:1, matrix:1, dca:1 or main`,
    )
  }
  return mixTargetKey(target)
}
