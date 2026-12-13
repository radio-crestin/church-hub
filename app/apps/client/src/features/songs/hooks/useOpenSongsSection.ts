import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'

import {
  clearSectionLastVisited,
  getSongsLastVisited,
} from '~/features/navigation'
import { useLibraryLoadingKnown } from '~/features/sync'
import { createLogger } from '~/utils/logger'
import { getSongById } from '../service'
import type { SongWithSlides } from '../types'

const logger = createLogger('app:songs')

const isSongsPath = (pathname: string) =>
  pathname === '/songs' || pathname.startsWith('/songs/')

/**
 * What pressing Songs in the navigation (sidebar, phone tab, its shortcut)
 * does. From another page it reopens the song last open on Songs, never the
 * one on the screen. On Songs itself it goes back to the list, which is then
 * the page Songs reopens.
 *
 * The returned function says whether it took the navigation over, so the
 * caller drops its own plain link to the list.
 */
export function useOpenSongsSection() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const libraryLoading = useLibraryLoadingKnown()

  /** Null when the song is gone; a failed load still opens it (its page retries). */
  const loadSong = useCallback(
    async (songId: number): Promise<SongWithSlides | null | undefined> => {
      try {
        return await queryClient.fetchQuery({
          queryKey: ['song', songId],
          queryFn: () => getSongById(songId),
        })
      } catch (error) {
        logger.warn(`Loading the last song ${songId} failed`, error)
        return undefined
      }
    },
    [queryClient],
  )

  const reopenSong = useCallback(
    async (songId: number, searchQuery?: string) => {
      const song = await loadSong(songId)
      // A song still arriving with the church's library isn't gone yet.
      const isGone =
        song === null && libraryLoading !== null && !libraryLoading.church
      if (isGone) {
        clearSectionLastVisited('songs')
        navigate({ to: '/songs' })
        return
      }
      navigate({
        to: '/songs/$songId',
        params: { songId: String(songId) },
        search: { q: searchQuery || undefined },
      })
    },
    [loadSong, libraryLoading, navigate],
  )

  return useCallback(
    (currentPath: string): boolean => {
      if (isSongsPath(currentPath)) {
        clearSectionLastVisited('songs')
        return false
      }
      const lastVisited = getSongsLastVisited()
      if (!lastVisited?.songId) return false
      void reopenSong(lastVisited.songId, lastVisited.searchQuery)
      return true
    },
    [reopenSong],
  )
}
