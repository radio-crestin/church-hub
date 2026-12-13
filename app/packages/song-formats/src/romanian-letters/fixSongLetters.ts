import { titleLettersFromLyrics } from './titleLettersFromLyrics'
import { toCommaBelow } from './toCommaBelow'

interface SongText {
  title: string
  author?: string | null
  slides: { content: string }[]
}

/**
 * The song with Romanian's comma-below letters in its title, author and
 * lyrics, and its title spelt as its lyrics spell it (titleLettersFromLyrics).
 */
export function fixSongLetters<T extends SongText>(song: T): T {
  const slides = song.slides.map((slide) => ({
    ...slide,
    content: toCommaBelow(slide.content),
  }))
  return {
    ...song,
    title: titleLettersFromLyrics(
      song.title,
      slides.map((slide) => slide.content),
    ),
    ...(song.author ? { author: toCommaBelow(song.author) } : {}),
    slides,
  }
}
