import type { Query, QueryClient } from '@tanstack/react-query'

/** First reads that are read once more when they arrive. */
const again = new WeakSet<Query>()

/**
 * Reads the queries on screen again: what they show changed. A first read
 * still on its way may have left before the change, and TanStack Query keeps
 * it instead of asking again, so it is read once more as soon as it arrives.
 */
export function readAgain(
  queryClient: QueryClient,
  queryKey: readonly unknown[],
): void {
  const onTheirWay = queryClient.getQueryCache().findAll({
    queryKey,
    fetchStatus: 'fetching',
    predicate: ({ state }) => state.data === undefined,
  })
  for (const query of onTheirWay) {
    if (again.has(query)) continue
    again.add(query)
    const readOnceMore = () => {
      again.delete(query)
      void queryClient.invalidateQueries({
        queryKey: query.queryKey,
        exact: true,
      })
    }
    // One that failed says so itself; the change it missed comes with its next read.
    query.promise?.then(readOnceMore, () => again.delete(query))
  }
  void queryClient.invalidateQueries({ queryKey })
}
