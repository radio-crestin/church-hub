import {
  infiniteQueryOptions,
  keepPreviousData,
  useInfiniteQuery,
} from '@tanstack/react-query'

import { getSongsShown } from '../service/songsShown'

export const SONGS_SHOWN_QUERY_KEY = ['songs', 'shown']

/**
 * The history of songs shown, a page at a time. Its key is one of the song
 * lists', which the socket refreshes as soon as a song goes on the screens.
 */
export const songsShownQuery = (search = '') =>
  infiniteQueryOptions({
    queryKey: [...SONGS_SHOWN_QUERY_KEY, search],
    queryFn: ({ pageParam, signal }) =>
      getSongsShown(search, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: ({ next }) => next,
    staleTime: 60_000,
  })

export function useSongsShown(search = '') {
  return useInfiniteQuery({
    ...songsShownQuery(search),
    placeholderData: keepPreviousData,
  })
}
