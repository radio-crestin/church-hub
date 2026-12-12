import { useInfiniteQuery } from '@tanstack/react-query'

import { fetchMemberChurches } from '../service/webSignIn'

/** How long a page read stands before it is asked again. */
const FRESH_MS = 60_000

/**
 * Every church a Church Hub super admin may open, a page at a time: their
 * own first, then the rest; a search asks the backend, which looks through
 * a window of churches per page.
 */
export function useAdminChurches(query: string) {
  return useInfiniteQuery({
    queryKey: ['admin-churches', query],
    queryFn: ({ pageParam }) =>
      fetchMemberChurches({ query, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    staleTime: FRESH_MS,
  })
}
