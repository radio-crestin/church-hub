import type { RoutingKind } from '../../routing/types'
import type { MixRef, MixSource } from '../types'

/**
 * What each of the mix's USB channels carries, Main L then R, or the bus:
 * X Air USB send sources (26-31 Bus 1-6, 36/37 Main L/R) or X32 output
 * sources (1/2 Main L/R, 4-19 Bus 1-16).
 */
export function mixSources(kind: RoutingKind, mix: MixRef): MixSource[] {
  if (mix.kind === 'main') {
    return kind === 'xair'
      ? [
          { source: 36, label: 'Main L' },
          { source: 37, label: 'Main R' },
        ]
      : [
          { source: 1, label: 'Main L' },
          { source: 2, label: 'Main R' },
        ]
  }
  return [
    {
      source: kind === 'xair' ? 25 + mix.number : 3 + mix.number,
      label: `Bus ${mix.number}`,
    },
  ]
}
