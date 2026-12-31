import { Music } from 'lucide-react'

import { useSearchSongs } from '~/features/songs/hooks/useSearchSongs'
import { useDebouncedValue } from '~/hooks/useDebouncedValue'
import { SongPreview } from '../components/SongPreview'
import type { AddItemMatch } from '../types'

const TYPED_FOR_MS = 150

export const songMatch = (song: {
  id: number
  title: string
  categoryName?: string | null
  keyLine?: string | null
}): AddItemMatch => ({
  key: `song-${song.id}`,
  icon: Music,
  title: song.title,
  detail: song.categoryName ?? undefined,
  keyLine: song.keyLine,
  adds: { songId: song.id },
  preview: <SongPreview songId={song.id} />,
})

/**
 * The songs with what is typed in their title or words, in the order of the
 * songs page's search. `typed` is as it was typed: a space at its end says the
 * last word is whole, which finds other songs first.
 */
export function useSongMatches(typed: string) {
  const { debouncedValue: searched } = useDebouncedValue(typed, TYPED_FOR_MS)
  const { data, isPlaceholderData, isFetching } = useSearchSongs(
    typed ? searched : '',
  )
  const isOfNow = searched === typed && !isPlaceholderData
  return {
    songs: typed ? (data ?? []) : [],
    /** They are for what is typed now, not for a few letters ago. */
    isSettled: !typed || (isOfNow && (data !== undefined || !isFetching)),
  }
}
