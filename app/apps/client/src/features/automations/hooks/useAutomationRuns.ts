import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query'

import { AUTOMATION_RUNS_KEY } from '../constants'
import { fetchRuns } from '../service/fetchRuns'

export const automationRunsQuery = () =>
  infiniteQueryOptions({
    queryKey: AUTOMATION_RUNS_KEY,
    queryFn: ({ pageParam }) => fetchRuns(pageParam),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => last.next,
  })

/** What the automations did, the newest first, a page at a time. */
export const useAutomationRuns = () => useInfiniteQuery(automationRunsQuery())
