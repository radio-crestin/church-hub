import type { RoutingSnapshot } from './types'

/** The X32 input routing set the console uses now (routswitch REC is the IN set). */
export function x32InputSet(snapshot: RoutingSnapshot): 'IN' | 'PLAY' {
  return snapshot.values['/config/routing/routswitch'] === 'PLAY'
    ? 'PLAY'
    : 'IN'
}
