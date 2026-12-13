import { isRomanianText } from './isRomanianText'
import { titleLettersFromLyrics } from './titleLettersFromLyrics'
import { toBreveA } from './toBreveA'
import { toCommaBelow } from './toCommaBelow'
import { htmlToPlainText } from '../htmlToPlainText'

interface SongText {
  title: string
  author?: string | null
  slides: { content: string }[]
}

/** Romanian's own letters: ș ț for the cedilla ş ţ, ă for the ã. */
const romanianLetters = (text: string) => toBreveA(toCommaBelow(text))

const textOf = ({ title, author, slides }: SongText) =>
  [
    title,
    author ?? '',
    ...slides.map((slide) => htmlToPlainText(slide.content)),
  ].join('\n')

/**
 * A Romanian song (isRomanianText) with Romanian's own letters in its title,
 * author and lyrics, and its title spelt as its lyrics spell it
 * (titleLettersFromLyrics). A song in another language stays as it is.
 */
export function fixSongLetters<T extends SongText>(song: T): T {
  if (!isRomanianText(textOf(song))) return song
  const slides = song.slides.map((slide) => ({
    ...slide,
    content: romanianLetters(slide.content),
  }))
  return {
    ...song,
    title: titleLettersFromLyrics(
      romanianLetters(song.title),
      slides.map((slide) => slide.content),
    ),
    ...(song.author ? { author: romanianLetters(song.author) } : {}),
    slides,
  }
}
