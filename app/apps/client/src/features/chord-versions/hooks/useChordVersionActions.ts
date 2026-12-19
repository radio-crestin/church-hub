import { useMutation, useQueryClient } from '@tanstack/react-query'

import type { ChordMapping } from '~/features/songs/types'
import { createLogger } from '~/utils/logger'
import { chordVersionsQueryKey } from './useChordVersions'
import {
  chooseChordVersion,
  createChordVersion,
  deleteChordVersion,
  makeChordVersionDefault,
  updateChordVersion,
} from '../service/chordVersions'

const logger = createLogger('chord-versions')

/** Every change to a song's chord versions, each refreshing them after. */
export function useChordVersionActions(songId: number) {
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: chordVersionsQueryKey(songId) })
  const options = {
    onSuccess: refresh,
    onError: (error: Error) => logger.error(`Chord version change: ${error}`),
  }

  return {
    choose: useMutation({
      mutationFn: (id: number | null) => chooseChordVersion(songId, id),
      ...options,
    }),
    create: useMutation({
      mutationFn: ({
        name,
        chordsBySlideId,
      }: {
        name: string
        chordsBySlideId?: Record<string, ChordMapping[] | null>
      }) => createChordVersion(songId, name, chordsBySlideId),
      ...options,
    }),
    rename: useMutation({
      mutationFn: ({ id, name }: { id: number; name: string }) =>
        updateChordVersion(id, { name }),
      ...options,
    }),
    setSlideChords: useMutation({
      mutationFn: ({
        id,
        slideId,
        chords,
      }: {
        id: number
        slideId: number
        chords: ChordMapping[] | null
      }) => updateChordVersion(id, { chordsBySlideId: { [slideId]: chords } }),
      ...options,
    }),
    remove: useMutation({
      mutationFn: (id: number) => deleteChordVersion(id),
      ...options,
    }),
    makeDefault: useMutation({
      mutationFn: (id: number) => makeChordVersionDefault(id),
      onSuccess: () => {
        void refresh()
        void queryClient.invalidateQueries({ queryKey: ['song', songId] })
      },
      onError: options.onError,
    }),
  }
}
