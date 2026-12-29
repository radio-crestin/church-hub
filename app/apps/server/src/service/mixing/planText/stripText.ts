import { type PlanText, text } from './planText'
import type { RoutingKind } from '../routing/types'
import { xairFxReturnOf } from '../routing/xairFxReturnOf'

/** "Ch 10", "the aux return", "FX return 2": an X Air strip (17 the aux return, 21-24 the FX returns) or a channel. */
export function stripText(kind: RoutingKind, strip: number): PlanText {
  if (kind !== 'xair' || strip <= 16) return text('label.ch', { n: strip })
  const fx = xairFxReturnOf(strip)
  return fx !== undefined
    ? text('label.fxReturn', { n: fx })
    : text('label.auxReturn')
}
