import type { RoutingKind } from '../../routing/types'

/** Mix buses per console kind. */
export const BUS_COUNT: Record<RoutingKind, number> = {
  xair: 6,
  x32: 16,
  wing: 16,
}
