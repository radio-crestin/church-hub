import { text } from '../../planText/planText'
import type { RoutingKind } from '../../routing/types'
import type { MixRef, MixSource } from '../types'

/**
 * What each of the mix's USB channels carries, Main L then R, or the bus:
 * X Air USB send sources (26-31 Bus 1-6, 36/37 Main L/R) or X32 output
 * sources (1/2 Main L/R, 4-19 Bus 1-16).
 */
export function mixSources(kind: RoutingKind, mix: MixRef): MixSource[] {
  if (mix.kind === 'main') {
    const [left, right] = kind === 'xair' ? [36, 37] : [1, 2]
    return [
      { source: left as number, label: text('label.mainL') },
      { source: right as number, label: text('label.mainR') },
    ]
  }
  return [
    {
      source: kind === 'xair' ? 25 + mix.number : 3 + mix.number,
      label: text('label.bus', { n: mix.number }),
    },
  ]
}
