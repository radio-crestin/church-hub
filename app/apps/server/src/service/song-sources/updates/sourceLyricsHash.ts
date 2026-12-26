import type { SourceSong } from '@church-hub/song-formats'

import { lyricsHash } from '../../songs'

/** A check asks for each song's more than once. */
const known = new WeakMap<SourceSong, string | null>()

/** A source song's lyrics fingerprint, as its slides would be stored here. */
export function sourceLyricsHash(song: SourceSong): string | null {
  let hash = known.get(song)
  if (hash === undefined) {
    hash = lyricsHash(song.parsed.slides.map((slide) => slide.htmlContent))
    known.set(song, hash)
  }
  return hash
}
