import { useInfiniteQuery } from '@tanstack/react-query'

import { fetchSharedLibraries } from '../service/sharedLibraries'

/** Every shared song library on the service, a page at a time (super admins). */
export function useSharedLibraries(ticket: string) {
  return useInfiniteQuery({
    queryKey: ['shared-libraries', ticket],
    queryFn: ({ pageParam }) => fetchSharedLibraries(ticket, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  })
}
