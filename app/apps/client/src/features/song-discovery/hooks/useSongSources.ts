import { useQuery } from '@tanstack/react-query'

import { hasPcTools } from '~/features/app-runtime'
import type { SongSource } from '../providers'
import { getSongSources } from '../service/songSourcesApi'

export const SONG_SOURCES_QUERY_KEY = ['song-sources'] as const

/**
 * Every song source the app can import from, built-in first. None
 * without the church PC's app (they are its own), only the song files opened.
 */
export function useSongSources(enabled = true) {
  return useQuery<SongSource[]>({
    queryKey: SONG_SOURCES_QUERY_KEY,
    queryFn: getSongSources,
    staleTime: 1000 * 60 * 5,
    enabled: enabled && hasPcTools(),
  })
}
