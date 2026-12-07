import { useInfiniteQuery } from '@tanstack/react-query'

import {
  fetchMemberChurches,
  type MemberChurchesPage,
} from '../service/webSignIn'

/**
 * Every church a Church Hub super admin may open, a page at a time: their
 * own first, then the rest; a search asks the backend, which looks through
 * a window of churches per page. `first`: the page the sign-in already read.
 */
export function useAdminChurches(
  ticket: string,
  query: string,
  first: MemberChurchesPage,
) {
  return useInfiniteQuery({
    queryKey: ['admin-churches', ticket, query],
    queryFn: ({ pageParam }) =>
      fetchMemberChurches(ticket, { query, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    initialData: query
      ? undefined
      : { pages: [first], pageParams: [null as string | null] },
  })
}
