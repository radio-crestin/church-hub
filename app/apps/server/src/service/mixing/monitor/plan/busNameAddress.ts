import { pad2 } from '@church-hub/mixer-osc'

import type { RoutingKind } from '../../routing/types'

/** A bus's name on the console: `/bus/03/config/name` (X32, WING), `/bus/3/config/name` (X Air). */
export function busNameAddress(kind: RoutingKind, bus: number): string {
  return kind === 'xair'
    ? `/bus/${bus}/config/name`
    : `/bus/${pad2(bus)}/config/name`
}
