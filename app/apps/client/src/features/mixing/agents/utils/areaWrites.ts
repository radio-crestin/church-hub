import type { QueryClient } from '@tanstack/react-query'

import type { AgentArea } from '../constants'

const counts = new WeakMap<QueryClient, Map<AgentArea, number>>()

/**
 * This screen's writes to an area still on their way, from their start to
 * their settling: a read of the area meanwhile could bring back what the
 * screen already moved past. `by` counts one in (1) or out (-1); returns
 * how many are left.
 */
export function countAreaWrite(
  queryClient: QueryClient,
  area: AgentArea,
  by: 1 | -1 | 0,
): number {
  const areas = counts.get(queryClient) ?? new Map<AgentArea, number>()
  counts.set(queryClient, areas)
  const left = (areas.get(area) ?? 0) + by
  areas.set(area, left)
  return left
}
