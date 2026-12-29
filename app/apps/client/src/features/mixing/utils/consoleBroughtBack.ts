import type { MixChange } from '../types'

/** The console an undo put back in the list, which doesn't connect it; null for none. A virtual mixer is there again at once. */
export function consoleBroughtBack(
  undone: MixChange[],
): { id: string; name: string | null } | null {
  for (const { change, after } of undone) {
    const { target, param } = change
    if (target.kind !== 'mixer' || target.mixer === 'virtual') continue
    if (param === 'saved' && after) {
      return { id: target.id, name: JSON.parse(String(after)).name }
    }
  }
  return null
}
