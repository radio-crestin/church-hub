import { hashKey, type QueryClient, type QueryKey } from '@tanstack/react-query'

const counts = new WeakMap<QueryClient, Map<string, number>>()

/**
 * This screen's writes still on their way that it already shows in one read
 * (its query key), from their start to their settling: reading it again
 * meanwhile could bring back what the screen already moved past. `by`
 * counts one in (1) or out (-1); returns how many are left.
 */
export function countHeldRead(
  queryClient: QueryClient,
  queryKey: QueryKey,
  by: 1 | -1 | 0,
): number {
  const held = counts.get(queryClient) ?? new Map<string, number>()
  counts.set(queryClient, held)
  const key = hashKey(queryKey)
  const left = (held.get(key) ?? 0) + by
  if (left > 0) held.set(key, left)
  else held.delete(key)
  return left
}
