import type { RoutingSnapshot } from '../types'

/** The X32 input routing set the console uses now: `/config/routing/routswitch` picks IN or PLAY. */
export function x32InputSet(snapshot: RoutingSnapshot): 'IN' | 'PLAY' {
  return snapshot.values['/config/routing/routswitch'] === 'PLAY' ? 'PLAY' : 'IN'
}
