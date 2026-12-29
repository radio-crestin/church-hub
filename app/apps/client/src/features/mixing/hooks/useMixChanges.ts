import { useInfiniteQuery } from '@tanstack/react-query'

import { MIX_CHANGES_QUERY_KEY } from '../constants'
import { fetchMixChanges } from '../service/fetchMixChanges'
import type { ChangeLogFilter } from '../types'

const EVERY_CHANGE: ChangeLogFilter = {}

/** The change log (or only what `filter` names), newest first, a page at a time; re-read on the `mixing_changed` ping. */
export function useMixChanges(enabled: boolean, filter = EVERY_CHANGE) {
  return useInfiniteQuery({
    queryKey: [...MIX_CHANGES_QUERY_KEY, filter],
    queryFn: ({ pageParam }) => fetchMixChanges(filter, pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => page.nextBefore ?? undefined,
    enabled,
  })
}
