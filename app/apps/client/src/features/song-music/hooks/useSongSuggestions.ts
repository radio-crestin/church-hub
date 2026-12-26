import { useQuery } from '@tanstack/react-query'

import { getSongSuggestions } from '../service/songMusic'
import { songMusicKeys } from '../service/songMusicKeys'

/** The songs Church Hub thinks the music files without one play. */
export function useSongSuggestions() {
  return useQuery({
    queryKey: songMusicKeys.suggestions,
    queryFn: getSongSuggestions,
  })
}
