import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { agentQueryKey } from '../../agents/constants'
import { callMixingTool } from '../../agents/service/callMixingTool'
import type { BandSong } from '../types'

/** Takes a song off its band at once, and keeps it so Undo can put it back (no confirm). */
export function useRemoveBandSong() {
  const queryClient = useQueryClient()
  const [removed, setRemoved] = useState<BandSong | null>(null)
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: agentQueryKey('performers') })
  const remove = useMutation({
    mutationFn: async (song: BandSong) => {
      await callMixingTool('song_remove', {
        bandId: song.bandId,
        songId: song.id,
        confirm: true,
      })
      return song
    },
    onSuccess: setRemoved,
    onSettled: refresh,
  })
  const undo = useMutation({
    mutationFn: (song: BandSong) =>
      callMixingTool('song_set', {
        bandId: song.bandId,
        target: song.target,
        ...(song.songId === null
          ? { name: song.name, key: song.key, tempoBpm: song.tempoBpm }
          : { songId: song.songId }),
      }),
    onSuccess: () => setRemoved(null),
    onSettled: refresh,
  })
  return { removed, remove, undo }
}
