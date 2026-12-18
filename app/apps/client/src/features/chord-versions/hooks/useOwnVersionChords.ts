import { useMutation, useQueryClient } from '@tanstack/react-query'

import type { ChordMapping } from '~/features/songs/types'
import { usePermissions } from '~/provider/permissions-provider'
import { createLogger } from '~/utils/logger'
import { chordVersionsQueryKey, useChordVersions } from './useChordVersions'
import { updateChordVersion } from '../service/chordVersions'
import type { SongChordVersions } from '../types'

const logger = createLogger('chord-versions')

/**
 * The song editors' chords when this user's pick is a version of their own:
 * they read and change that version (saved at once) rather than the song's
 * default chords. Null for the default pick, someone else's version, or a
 * song not saved yet.
 */
export function useOwnVersionChords(songId: number | null) {
  const { userId } = usePermissions()
  const { current } = useChordVersions(userId ? songId : null)
  const queryClient = useQueryClient()
  const key = chordVersionsQueryKey(songId ?? 0)

  const update = useMutation({
    mutationFn: (change: {
      id: number
      slideId: number
      chords: ChordMapping[] | null
    }) =>
      updateChordVersion(change.id, {
        chordsBySlideId: { [change.slideId]: change.chords },
      }),
    // The editor shows the chord as it is placed, not after the round trip.
    onMutate: ({ id, slideId, chords }) =>
      queryClient.setQueryData<SongChordVersions>(key, (data) =>
        data
          ? {
              ...data,
              versions: data.versions.map((version) =>
                version.id === id
                  ? {
                      ...version,
                      chordsBySlideId: {
                        ...version.chordsBySlideId,
                        [slideId]: chords,
                      },
                    }
                  : version,
              ),
            }
          : data,
      ),
    onError: (error) => logger.error(`Chord version change: ${error}`),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  })

  if (!current || current.ownerUserId !== userId) return null
  return {
    name: current.name,
    chordsOf: (slideId: number) => current.chordsBySlideId[slideId] ?? [],
    setChords: (slideId: number, chords: ChordMapping[] | null) =>
      update.mutate({
        id: current.id,
        slideId,
        chords: chords?.length ? chords : null,
      }),
  }
}
