import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { agentQueryKey } from '../../agents/constants'
import { callMixingTool } from '../../agents/service/callMixingTool'
import type { BandSong } from '../types'

/**
 * Takes a song off its band at once (no confirm); Undo puts it back whole
 * (song_restore: its id, target, notes, saved settings and singer changes)
 * within 10 minutes.
 */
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
    onMutate: () => {
      undo.reset()
    },
    onSuccess: setRemoved,
    onSettled: refresh,
  })
  const undo = useMutation({
    mutationFn: (song: BandSong) =>
      callMixingTool('song_restore', { bandId: song.bandId, id: song.id }),
    onMutate: () => {
      remove.reset()
    },
    onSuccess: () => setRemoved(null),
    onSettled: refresh,
  })
  return { removed, remove, undo }
}
