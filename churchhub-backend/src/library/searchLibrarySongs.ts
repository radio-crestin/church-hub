import { normalizeLyrics } from '@church-hub/song-formats/library/normalizeLyrics'
import type { LibraryManifest } from '@church-hub/song-formats/library/types'

const MAX_RESULTS = 20

/** Library songs whose title holds the query (to merge a submission into). */
export function searchLibrarySongs(
  manifest: LibraryManifest | null,
  query: string
): Array<{ id: string; title: string }> {
  const needle = normalizeLyrics([query])
  return (manifest?.songs ?? [])
    .filter((song) => !needle || normalizeLyrics([song.title]).includes(needle))
    .slice(0, MAX_RESULTS)
    .map(({ id, title }) => ({ id, title }))
}
