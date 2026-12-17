import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query'

import { getSongsPaginated } from '../../songs/service'

const PAGE_SIZE = 30

export const presentedSongsQueryKey = ['songs', 'presented', 'infinite']

/** The songs shown lately, a page at a time. */
export const presentedSongsQuery = () =>
  infiniteQueryOptions({
    queryKey: presentedSongsQueryKey,
    queryFn: ({ pageParam, signal }) =>
      getSongsPaginated(PAGE_SIZE, pageParam, { presentedOnly: true }, signal),
    getNextPageParam: (lastPage, _, lastPageParam) =>
      lastPage.hasMore ? lastPageParam + PAGE_SIZE : undefined,
    initialPageParam: 0,
    staleTime: 5000,
  })

export function usePresentedSongs() {
  return useInfiniteQuery({ ...presentedSongsQuery(), refetchInterval: 10000 })
}
