import type { QueryClient } from '@tanstack/react-query'

/**
 * More of the church's library went in during its first sync: the songs
 * lists showing still at their first page read it again (more on their
 * way). A list scrolled further waits for the end (applyLibraryLoading):
 * reading every page it loaded each time would slow the sync it waits for.
 */
export function applyLibraryProgress(queryClient: QueryClient): void {
  const lists = queryClient
    .getQueryCache()
    .findAll({ queryKey: ['songs'], type: 'active' })
  for (const list of lists) {
    const pages = (list.state.data as { pages?: unknown[] } | undefined)?.pages
    if (pages && pages.length > 1) continue
    void queryClient.invalidateQueries({ queryKey: list.queryKey, exact: true })
  }
}
