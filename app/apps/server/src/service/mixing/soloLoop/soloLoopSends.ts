import { pad2 } from '@church-hub/mixer-osc'

import { consoleLayout } from '../console/consoleLayout'
import { mixerFamily } from '../family/mixerFamily'
import type { ConsoleKind } from '../types'

/** Every send on a channel strip by its index ("01"), in words: the buses, then the X Air's FX sends, or a WING's matrices ("mx1") and mains ("m2"). */
export function soloLoopSends(kind: ConsoleKind): {
  index: string
  what: string
  to: { kind: 'bus' | 'fxsend' | 'matrix' | 'extramain'; number: number }
}[] {
  const layout = consoleLayout(kind)
  const buses = layout.counts.bus
  if (mixerFamily(kind) === 'wing') {
    const { bus, matrix, extramain } = layout.counts
    const each = (count: number) => Array.from({ length: count }, (_, i) => i)
    return [
      ...each(bus).map((i) => ({
        index: pad2(i + 1),
        what: `bus ${i + 1}`,
        to: { kind: 'bus' as const, number: i + 1 },
      })),
      ...each(matrix).map((i) => ({
        index: `mx${i + 1}`,
        what: `matrix ${i + 1}`,
        to: { kind: 'matrix' as const, number: i + 1 },
      })),
      ...each(extramain).map((i) => ({
        index: `m${i + 2}`,
        what: `Main ${i + 2}`,
        to: { kind: 'extramain' as const, number: i + 2 },
      })),
    ]
  }
  return Array.from({ length: layout.sends }, (_, i) => ({
    index: pad2(i + 1),
    what: i < buses ? `bus ${i + 1}` : `FX send ${i + 1 - buses}`,
    to:
      i < buses
        ? { kind: 'bus' as const, number: i + 1 }
        : { kind: 'fxsend' as const, number: i + 1 - buses },
  }))
}
