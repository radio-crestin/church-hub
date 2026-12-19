import { soloSwitchStrip } from '@church-hub/mixer-osc'

import { soloModelOf } from './soloModelOf'
import type { SoloState } from './types'
import type { ConsoleKind } from '../types'

/** The strips soloed in a solo state, by label ("Ch 3", "Bus 2"): what the person was listening to. */
export function soloedIn(state: SoloState, kind: ConsoleKind): string[] {
  return state.switches
    .filter((s) => s.value === 'ON')
    .map((s) => {
      const sw = Number(/(\d\d)$/.exec(s.address)?.[1])
      return soloSwitchStrip(soloModelOf(kind), sw)?.label ?? s.address
    })
}
