import { useInfiniteQuery } from '@tanstack/react-query'

import { MIX_CHANGES_QUERY_KEY } from '../constants'
import { fetchMixChanges } from '../service/fetchMixChanges'

/** The change log, newest first, a page at a time; re-read on the `mixing_changed` ping. */
export function useMixChanges(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: MIX_CHANGES_QUERY_KEY,
    queryFn: ({ pageParam }) => fetchMixChanges(pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => page.nextBefore ?? undefined,
    enabled,
  })
}
