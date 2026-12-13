import type { LibraryManifestSong } from '@church-hub/song-formats'

const plain = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

/** A library's songs whose title holds every word of `query` (any case or diacritics), by title. */
export function filterLibrarySongs(
  songs: LibraryManifestSong[],
  query: string,
): LibraryManifestSong[] {
  const words = plain(query).split(/\s+/).filter(Boolean)
  return songs
    .filter((song) => words.every((word) => plain(song.title).includes(word)))
    .sort((a, b) => a.title.localeCompare(b.title))
}
