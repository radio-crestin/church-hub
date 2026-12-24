import { useMemo } from 'react'

import type { MusicFile } from '~/features/music/types'
import { useSongLinks } from './useSongLinks'
import { useSongSuggestions } from './useSongSuggestions'
import type { SongSuggestion } from '../types'

/**
 * The songs suggested for the tracks of a list, and their answers: one by
 * one, or all of them at once.
 */
export function useTrackSongs(tracks: MusicFile[]) {
  const { data: suggestions } = useSongSuggestions()
  const { link, unlink } = useSongLinks()

  const suggested = useMemo(() => {
    const byFile = new Map(suggestions?.map((s) => [s.fileId, s]))
    // A playlist can hold a track twice; its song is suggested once.
    return new Map(
      tracks.flatMap(({ id }) => {
        const suggestion = byFile.get(id)
        return suggestion ? [[id, suggestion] as const] : []
      }),
    )
  }, [suggestions, tracks])

  const confirm = (confirmed: SongSuggestion[]) =>
    link.mutate(
      confirmed.map(({ fileId, song }) => ({ fileId, songId: song.id })),
    )

  return {
    suggested,
    isBusy: link.isPending || unlink.isPending,
    confirm,
    reject: ({ fileId, song }: SongSuggestion) =>
      unlink.mutate({ fileId, songId: song.id }),
  }
}
