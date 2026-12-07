import type { SongSelection } from '~/features/songs/components/SongSelectionPicker'
import { fetchJsonWithStatus } from '~/utils/fetcher'

interface ApiResponse<T> {
  data?: T
  error?: string
  code?: string
}

/** A refusal, with the code the UI words it by (rate_limited, too_many_songs…). */
export class SongLibraryError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code)
    this.name = 'SongLibraryError'
  }
}

/** A whole category (up to 500 songs) goes in one request: give it time. */
const TIMEOUT_MS = 90_000

/** Sends the chosen songs and categories to the Church Hub Library's curators. */
export async function submitSongsToLibrary(
  selection: SongSelection,
  note: string,
): Promise<{ batchId: string; submitted: number }> {
  const { status, body } = await fetchJsonWithStatus<
    ApiResponse<{ batchId: string; submitted: number }>
  >('/api/song-library-submissions', {
    method: 'POST',
    timeout: TIMEOUT_MS,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      songIds: selection.songs.map((song) => song.id),
      categoryIds: selection.categoryIds,
      note,
    }),
  })
  if (body.data === undefined) {
    throw new SongLibraryError(body.code ?? body.error ?? 'failed', status)
  }
  return body.data
}
