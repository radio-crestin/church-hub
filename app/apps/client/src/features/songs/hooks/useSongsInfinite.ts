import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query'

import { SONGS_PAGE_SIZE } from '../constants/songsPageSize'
import { getSongsPaginated, type SongFilters } from '../service'

/** The songs list, a page of SONGS_PAGE_SIZE at a time. */
export const songsInfiniteQuery = (filters?: SongFilters) =>
  infiniteQueryOptions({
    queryKey: ['songs', 'infinite', filters],
    queryFn: ({ pageParam, signal }) =>
      getSongsPaginated(SONGS_PAGE_SIZE, pageParam, filters, signal),
    getNextPageParam: (lastPage, _, lastPageParam) =>
      lastPage.hasMore ? lastPageParam + SONGS_PAGE_SIZE : undefined,
    initialPageParam: 0,
    // Kept a minute: the socket refreshes every song list as soon as a song
    // changes or is presented (song_updated, sync_applied), and again after
    // it was down (refreshLibraryAfterGap), so reopening the page within a
    // minute asks the server for nothing it already has.
    staleTime: 60_000,
  })

export function useSongsInfinite(filters?: SongFilters, enabled = true) {
  // Note: Prefetching is handled by the IntersectionObserver in SongList.tsx
  // which triggers fetchNextPage() with a 200px rootMargin for preloading.
  // In alphabet fast-scroll mode its first page shows until the full list,
  // loaded in one request (useAllSongsAlphabetical), is in.
  return useInfiniteQuery({ ...songsInfiniteQuery(filters), enabled })
}
