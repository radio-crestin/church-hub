import { stripOf } from './stripOf'
import { parseTargetKey } from '../../parseTargetKey'

const NOT_STRIPS = new Set(['send', 'fx', 'headamp', 'console'])

/** A strip's name as a picture's label; none for a send, an effect or a preamp, or a strip with no name. */
export function stripNameOf(key: string): string | undefined {
  if (NOT_STRIPS.has(parseTargetKey(key).kind)) return undefined
  return stripOf(key).name || undefined
}
