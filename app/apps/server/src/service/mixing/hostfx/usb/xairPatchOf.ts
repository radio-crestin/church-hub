import {
  XAIR_INSRC_VALUES,
  type XairPatch,
  xairEnumIndex,
} from '@church-hub/mixer-osc'

import { xairInsrcAddress } from './xairInsrcAddress'
import type { RoutingSnapshot } from '../types'

/** The input patch: channel → insrc index; a channel the console didn't report maps to undefined. */
export function xairPatchOf(snapshot: RoutingSnapshot): XairPatch {
  const patch = new Map<number, number | undefined>()
  for (let channel = 1; channel <= 16; channel++) {
    patch.set(
      channel,
      xairEnumIndex(snapshot.values[xairInsrcAddress(channel)], XAIR_INSRC_VALUES),
    )
  }
  return patch
}
