import { useQuery } from '@tanstack/react-query'

import { getSongMusic } from '../service/songMusic'
import { songMusicKeys } from '../service/songMusicKeys'

/** A song's music files, then the ones that may be its. */
export function useSongMusic(songId: number, enabled = true) {
  return useQuery({
    queryKey: songMusicKeys.ofSong(songId),
    queryFn: () => getSongMusic(songId),
    enabled,
  })
}
