import type { RoutingSnapshot } from '../types'
import { xairPatchOf } from '../xairPatchOf'

/**
 * The X Air input patch (Ch 1-16's insrc) as a short hash, so an approval made on one patch is not replayed on
 * another. "unknown" when the snapshot holds none.
 */
export function patchHash(snapshot: RoutingSnapshot): string {
  const patch = xairPatchOf(snapshot)
  if (![...patch.values()].some((index) => index !== undefined))
    return 'unknown'
  const text = Array.from(
    { length: 16 },
    (_, i) => patch.get(i + 1) ?? '?',
  ).join(',')
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}
