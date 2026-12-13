import { useInfiniteQuery } from '@tanstack/react-query'

import { SONGS_PAGE_SIZE } from '../constants/songsPageSize'
import {
  getSongsPaginated,
  type PaginatedSongsResult,
  type SongFilters,
} from '../service'

export function useSongsInfinite(filters?: SongFilters, enabled = true) {
  // Note: Prefetching is handled by the IntersectionObserver in SongList.tsx
  // which triggers fetchNextPage() with a 200px rootMargin for preloading.
  // In alphabet fast-scroll mode its first page shows until the full list,
  // loaded in one request (useAllSongsAlphabetical), is in.
  return useInfiniteQuery<PaginatedSongsResult>({
    queryKey: ['songs', 'infinite', filters],
    queryFn: ({ pageParam, signal }) =>
      getSongsPaginated(SONGS_PAGE_SIZE, pageParam as number, filters, signal),
    getNextPageParam: (lastPage, _, lastPageParam) =>
      lastPage.hasMore
        ? (lastPageParam as number) + SONGS_PAGE_SIZE
        : undefined,
    initialPageParam: 0,
    // Kept a minute: the socket refreshes every song list as soon as a song
    // changes or is presented (song_updated, sync_applied), and again after
    // it was down (refreshLibraryAfterGap), so reopening the page within a
    // minute asks the server for nothing it already has.
    staleTime: 60_000,
    enabled,
  })
}
