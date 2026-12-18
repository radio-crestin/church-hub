import type { XairPatch } from '@church-hub/mixer-osc'

/** True when the snapshot knows the patch of at least one channel. */
export function knowsXairPatch(patch: XairPatch): boolean {
  return [...patch.values()].some((index) => index !== undefined)
}
