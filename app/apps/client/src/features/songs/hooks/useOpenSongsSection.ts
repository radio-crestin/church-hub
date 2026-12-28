import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { useCallback } from 'react'

import {
  clearSectionLastVisited,
  getSongsLastVisited,
  type SongsLastVisited,
} from '~/features/navigation'
import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { openAsLeft } from '~/features/navigation/service/openAsLeft'
import { useLibraryLoadingKnown } from '~/features/sync'
import { songQuery } from './useSong'

/**
 * The song, from the cache when it is there (useWarmPagesWhenIdle keeps it
 * warm), else from the server; also from the server once a change to it was
 * announced (song_updated, a deletion too). Null when the song is gone,
 * undefined when it failed to load (its page retries).
 */
function lastSong(queryClient: QueryClient, songId: number) {
  const query = songQuery(songId)
  if (!queryClient.getQueryState(query.queryKey)?.isInvalidated) {
    return cacheQuery(query)
  }
  return queryClient.fetchQuery(query).catch(() => undefined)
}

const isSongsPath = (pathname: string) =>
  pathname === '/songs' || pathname.startsWith('/songs/')

/**
 * What pressing Songs in the navigation (sidebar, phone tab, its shortcut)
 * does. From another page it opens Songs as it was left (openAsLeft), else the
 * song last open there, never the one on the screen, with the search it was
 * opened from behind it: Back goes there. On Songs itself it goes back to the list, which is then
 * the page Songs reopens.
 *
 * The returned function says whether it took the navigation over, so the
 * caller drops its own plain link to the list.
 */
export function useOpenSongsSection() {
  const navigate = useNavigate()
  const router = useRouter()
  const queryClient = useQueryClient()
  const libraryLoading = useLibraryLoadingKnown()

  const reopenSong = useCallback(
    async (songId: number, { searchQuery, aiSearchId }: SongsLastVisited) => {
      const song = await lastSong(queryClient, songId)
      // A song still arriving with the church's library isn't gone yet.
      const isGone =
        song === null && libraryLoading !== null && !libraryLoading.church
      if (isGone) {
        clearSectionLastVisited('songs')
        navigate({ to: '/songs' })
        return
      }
      if (openAsLeft(router, '/songs')) return
      const search = { q: searchQuery || undefined, aiSearchId }
      navigate({
        to: '/songs/$songId',
        params: { songId: String(songId) },
        search,
        state: { searchBehind: { to: '/songs', search } },
      })
    },
    [libraryLoading, navigate, queryClient, router],
  )

  return useCallback(
    (currentPath: string): boolean => {
      if (isSongsPath(currentPath)) {
        clearSectionLastVisited('songs')
        return false
      }
      const lastVisited = getSongsLastVisited()
      if (!lastVisited?.songId) return openAsLeft(router, '/songs')
      void reopenSong(lastVisited.songId, lastVisited)
      return true
    },
    [reopenSong, router],
  )
}
