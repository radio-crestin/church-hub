import { text } from '../../planText/planText'
import type { RoutingKind } from '../../routing/types'
import type { MixRef, MixSource } from '../types'

/**
 * What each of the mix's USB channels carries, Main L then R, or the bus:
 * X Air USB send sources (26-31 Bus 1-6, 36/37 Main L/R) or X32 output
 * sources (1/2 Main L/R, 4-19 Bus 1-16). A WING's mixes are all in stereo:
 * MAIN 1-2 is Main 1, BUS 5-6 is Bus 3.
 */
export function mixSources(kind: RoutingKind, mix: MixRef): MixSource[] {
  if (kind === 'wing') {
    const main = mix.kind === 'main'
    const right = main ? 2 : mix.number * 2
    return [right - 1, right].map((source, side) => ({
      group: main ? 'MAIN' : 'BUS',
      source,
      label: main
        ? text(side ? 'label.mainR' : 'label.mainL')
        : text('label.bus', { n: mix.number }),
    }))
  }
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
