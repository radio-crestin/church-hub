import type { ParsedBook } from '../../../../../server/src/service/bible/types'

/** A place in a Bible: a book's and its chapter's indexes. */
export interface BiblePlace {
  book: number
  chapter: number
}

/** The chapter before (-1) or after (+1) `place`, across books; null past either end. */
export function stepChapter(
  books: ParsedBook[],
  place: BiblePlace,
  step: -1 | 1,
): BiblePlace | null {
  const chapter = place.chapter + step
  if (chapter >= 0 && chapter < books[place.book].chapters.length) {
    return { book: place.book, chapter }
  }
  const book = place.book + step
  if (book < 0 || book >= books.length) return null
  return { book, chapter: step === 1 ? 0 : books[book].chapters.length - 1 }
}
