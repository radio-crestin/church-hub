import { useInfiniteQuery } from '@tanstack/react-query'

import { AUTOMATION_RUNS_KEY } from '../constants'
import { fetchRuns } from '../service/fetchRuns'

/** What the automations did, the newest first, a page at a time. */
export function useAutomationRuns() {
  return useInfiniteQuery({
    queryKey: AUTOMATION_RUNS_KEY,
    queryFn: ({ pageParam }) => fetchRuns(pageParam),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => last.next,
  })
}
