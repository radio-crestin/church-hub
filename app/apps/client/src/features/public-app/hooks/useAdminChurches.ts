import { useInfiniteQuery } from '@tanstack/react-query'

import {
  fetchMemberChurches,
  type MemberChurchesPage,
} from '../service/webSignIn'

/** How long a page read stands before it is asked again. */
const FRESH_MS = 60_000

/**
 * Every church a Church Hub super admin may open, a page at a time: their
 * own first, then the rest; a search asks the backend, which looks through
 * a window of churches per page. `first`: the page the sign-in already read.
 */
export function useAdminChurches(query: string, first: MemberChurchesPage) {
  return useInfiniteQuery({
    queryKey: ['admin-churches', query],
    queryFn: ({ pageParam }) =>
      fetchMemberChurches({ query, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    initialData: query
      ? undefined
      : { pages: [first], pageParams: [null as string | null] },
    // The sign-in's page was just read: not asked again on mount.
    staleTime: FRESH_MS,
  })
}
