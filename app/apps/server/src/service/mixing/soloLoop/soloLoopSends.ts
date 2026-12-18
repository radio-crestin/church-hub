import { pad2 } from '@church-hub/mixer-osc'

import { consoleLayout } from '../console/consoleLayout'
import type { ConsoleKind } from '../types'

/** Every send on a channel strip by its index ("01"), in words: the buses, then the X Air's FX sends. */
export function soloLoopSends(kind: ConsoleKind): {
  index: string
  what: string
  to: { kind: 'bus' | 'fxsend'; number: number }
}[] {
  const layout = consoleLayout(kind)
  const buses = layout.counts.bus
  return Array.from({ length: layout.sends }, (_, i) => ({
    index: pad2(i + 1),
    what: i < buses ? `bus ${i + 1}` : `FX send ${i + 1 - buses}`,
    to:
      i < buses
        ? { kind: 'bus' as const, number: i + 1 }
        : { kind: 'fxsend' as const, number: i + 1 - buses },
  }))
}
