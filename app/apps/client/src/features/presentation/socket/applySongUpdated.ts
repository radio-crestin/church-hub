import type { QueryClient } from '@tanstack/react-query'

import {
  getSongById,
  type PaginatedSongsResult,
} from '~/features/songs/service'
import type { Song, SongWithSlides } from '~/features/songs/types'
import { createLogger } from '~/utils/logger'
import { presentationStateQueryKey } from '../hooks/usePresentationState'
import type { PresentationState } from '../types'

const logger = createLogger('WebSocket')

const songQueryKey = (songId: number) => ['song', songId] as const
/** The whole library in one list (useAllSongsAlphabetical): up to 100k songs. */
const isAlphabetical = (queryKey: readonly unknown[]) =>
  queryKey[0] === 'songs' && queryKey[1] === 'alphabetical'

/**
 * A song was saved or presented (`song_updated`, sent each time a song goes
 * live): its own query, the schedules showing it and the live slides follow.
 * The paged song lists load again (a page each, and a presented song moves
 * to the top of "last played"); the full alphabetical list instead takes
 * the song's new fields in place, so going live never reloads the library.
 */
export async function applySongUpdated(
  queryClient: QueryClient,
  songId: number,
): Promise<void> {
  // Never reset the paged lists: a reset drops the loaded pages, so the page
  // scrolled back to the top after each saved gama (T-076).
  void queryClient.invalidateQueries({
    queryKey: ['songs'],
    predicate: ({ queryKey }) => !isAlphabetical(queryKey),
  })
  void queryClient.invalidateQueries({ queryKey: ['schedule'] })

  const needsSong =
    queryClient.isFetching({ queryKey: songQueryKey(songId) }) > 0 ||
    queryClient.getQueryCache().find({ queryKey: songQueryKey(songId) }) ||
    queryClient.getQueriesData({ queryKey: ['songs', 'alphabetical'] }).length >
      0 ||
    livePresentedSong(queryClient) === songId
  if (!needsSong) return

  let song: SongWithSlides | null
  try {
    // A read already on its way may predate this save: start a new one.
    await queryClient.cancelQueries({ queryKey: songQueryKey(songId) })
    song = await queryClient.fetchQuery({
      queryKey: songQueryKey(songId),
      queryFn: () => getSongById(songId),
      staleTime: 0,
    })
  } catch (error) {
    // The lists stay as they were; the next change or gap reads them again.
    logger.warn(`Reading song ${songId} after its update failed: ${error}`)
    return
  }
  updateAlphabeticalLists(queryClient, songId, song)
  if (song) updateLiveSlides(queryClient, song)
}

function livePresentedSong(queryClient: QueryClient): number | null {
  const state = queryClient.getQueryData<PresentationState>(
    presentationStateQueryKey,
  )
  return state?.temporaryContent?.type === 'song'
    ? state.temporaryContent.data.songId
    : null
}

/**
 * The song's fields into each alphabetical list holding it (the rail sorts
 * them itself). A list without it (a new song, or one a filter now takes
 * in) or a deleted song loads again: rare, and only then.
 */
function updateAlphabeticalLists(
  queryClient: QueryClient,
  songId: number,
  song: Song | null,
): void {
  for (const [
    queryKey,
    list,
  ] of queryClient.getQueriesData<PaginatedSongsResult>({
    queryKey: ['songs', 'alphabetical'],
  })) {
    const index = list?.songs.findIndex(({ id }) => id === songId) ?? -1
    if (!list || !song || index < 0) {
      void queryClient.invalidateQueries({ queryKey, exact: true })
      continue
    }
    const songs = [...list.songs]
    songs[index] = withFreshFields(songs[index], song)
    queryClient.setQueryData<PaginatedSongsResult>(queryKey, {
      ...list,
      songs,
    })
  }
}

/** The list's entry with the song's fields it carries, nothing more. */
function withFreshFields(entry: Song, song: Song): Song {
  const fresh = song as unknown as Record<string, unknown>
  const merged = { ...entry } as Record<string, unknown>
  for (const key of Object.keys(entry)) {
    if (key in fresh) merged[key] = fresh[key]
  }
  return merged as unknown as Song
}

/**
 * The presented song was edited: its live slides take the new text. Every
 * thing the projection renders per slide is carried over, not just the
 * lyrics: an edited font size or a bolded word must reach the screens too.
 */
function updateLiveSlides(queryClient: QueryClient, song: SongWithSlides) {
  const state = queryClient.getQueryData<PresentationState>(
    presentationStateQueryKey,
  )
  if (
    state?.temporaryContent?.type !== 'song' ||
    state.temporaryContent.data.songId !== song.id
  )
    return
  // Showing a chord version, the slides keep its chords: the server sends
  // them laid on the new text with the presentation state.
  const { chordVersionId } = state.temporaryContent.data
  const slides = state.temporaryContent.data.slides.map((slide) => {
    const fresh = song.slides.find(({ id }) => id === slide.id)
    return fresh
      ? {
          ...slide,
          content: fresh.content,
          chords: chordVersionId ? slide.chords : fresh.chords,
          styleOverrides: fresh.styleOverrides,
        }
      : slide
  })
  queryClient.setQueryData<PresentationState>(presentationStateQueryKey, {
    ...state,
    temporaryContent: {
      ...state.temporaryContent,
      data: { ...state.temporaryContent.data, slides },
    },
  })
}
