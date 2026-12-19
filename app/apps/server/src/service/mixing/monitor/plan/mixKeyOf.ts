import type { MixRef } from '../types'

/** A mix's id: "main", "bus-3". */
export function mixKeyOf(mix: MixRef): string {
  return mix.kind === 'main' ? 'main' : `bus-${mix.number}`
}
