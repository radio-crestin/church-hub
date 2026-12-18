import { useInfiniteQuery } from '@tanstack/react-query'

import { MIX_CHANGES_QUERY_KEY } from '../constants'
import { fetchMixChanges } from '../service/fetchMixChanges'
import type { ChangeFilter } from '../types'

/** The change log, newest first, a page at a time, within the filter; re-read on the `mixing_changed` ping. */
export function useMixChanges(enabled: boolean, filter?: ChangeFilter) {
  return useInfiniteQuery({
    queryKey: filter
      ? [...MIX_CHANGES_QUERY_KEY, filter]
      : MIX_CHANGES_QUERY_KEY,
    queryFn: ({ pageParam }) => fetchMixChanges(pageParam, filter),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => page.nextBefore ?? undefined,
    enabled,
  })
}
