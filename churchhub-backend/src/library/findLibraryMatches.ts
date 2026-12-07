import { lyricsFingerprint } from '@church-hub/song-formats/library/lyricsFingerprint'
import { normalizeLyrics } from '@church-hub/song-formats/library/normalizeLyrics'
import type { LibraryManifest } from '@church-hub/song-formats/library/types'

const MAX_MATCHES = 5

/** A library song like a submission: the same lyrics, or the same title. */
export interface LibraryMatch {
  id: string
  title: string
  sameLyrics: boolean
}

/**
 * Library songs a submission may duplicate: the same lyrics (their
 * fingerprint), then the same title, diacritics and punctuation aside.
 */
export async function findLibraryMatches(
  manifest: LibraryManifest | null,
  title: string,
  lyrics: string[]
): Promise<LibraryMatch[]> {
  if (!manifest) return []
  const fingerprint = await lyricsFingerprint(lyrics)
  const normalizedTitle = normalizeLyrics([title])
  const sameLyrics = manifest.songs.filter(
    (song) => fingerprint && song.fingerprint === fingerprint
  )
  const sameTitle = manifest.songs.filter(
    (song) => !sameLyrics.includes(song) && normalizeLyrics([song.title]) === normalizedTitle
  )
  return [
    ...sameLyrics.map((song) => ({ id: song.id, title: song.title, sameLyrics: true })),
    ...sameTitle.map((song) => ({ id: song.id, title: song.title, sameLyrics: false })),
  ].slice(0, MAX_MATCHES)
}
