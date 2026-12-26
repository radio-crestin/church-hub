import { useQuery } from '@tanstack/react-query'

import { lackingSongsInFull } from '../service/lackingSongsInFull'
import type { LackingEntry, LackingSong } from '../types'

/** One lacking song in full, read when it is opened. */
export function useLackingSong(entry: LackingEntry) {
  return useQuery<LackingSong>({
    queryKey: ['song-source-lacking-song', entry.sourceId, entry.songId],
    queryFn: async () => {
      const songs = await lackingSongsInFull(entry.sourceId, [entry])
      const song = songs.get(entry.tempId)
      if (!song) throw new Error(`${entry.title}: no longer in its source`)
      return song
    },
    initialData: entry.song,
  })
}
