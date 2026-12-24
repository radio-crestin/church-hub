import type { PixelBounds } from './styleUtils'

/**
 * The lyrics' box without the part the song's title sits in, so the words
 * never run over it. They keep the larger side of the title: above a title at
 * the bottom, below one at the top. A title beside the lyrics changes nothing.
 */
export function keepClearOfTitle(
  lyrics: PixelBounds,
  title: PixelBounds | undefined,
): PixelBounds {
  if (!title) return lyrics
  const lyricsBottom = lyrics.y + lyrics.height
  const titleBottom = title.y + title.height
  const overlaps =
    title.x < lyrics.x + lyrics.width &&
    lyrics.x < title.x + title.width &&
    title.y < lyricsBottom &&
    lyrics.y < titleBottom
  if (!overlaps) return lyrics

  const above = title.y - lyrics.y
  const below = lyricsBottom - titleBottom
  // The title covers the lyrics' whole height: no side is left to keep.
  if (above <= 0 && below <= 0) return lyrics
  return above >= below
    ? { ...lyrics, height: above }
    : { ...lyrics, y: titleBottom, height: below }
}
