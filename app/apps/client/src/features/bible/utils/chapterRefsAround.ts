import type { BibleBook } from '../types'

export interface ChapterRef {
  bookId: number
  bookIndex: number
  chapter: number
}

export interface ChapterRange {
  before: number
  after: number
}

/** The chapter the Bible page reads, with one either side when it opens. */
export const OPENING_CHAPTER_RANGE: ChapterRange = { before: 1, after: 1 }

/**
 * The chapters the Bible page scrolls through: `range.before` chapters
 * before the current one, the current one and `range.after` after it,
 * crossing into the books around it.
 */
export function chapterRefsAround(
  books: BibleBook[],
  currentBookId: number,
  currentChapter: number,
  range: ChapterRange,
): ChapterRef[] {
  const currentBookIndex = books.findIndex((b) => b.id === currentBookId)
  if (currentBookIndex < 0) return []
  const refs: ChapterRef[] = []

  let remainingBefore = range.before
  let bookIdx = currentBookIndex
  let ch = currentChapter - 1
  while (remainingBefore > 0 && bookIdx >= 0) {
    if (ch >= 1) {
      refs.unshift({
        bookId: books[bookIdx].id,
        bookIndex: bookIdx,
        chapter: ch,
      })
      remainingBefore--
      ch--
    } else {
      bookIdx--
      if (bookIdx >= 0) ch = books[bookIdx].chapterCount
    }
  }

  refs.push({
    bookId: currentBookId,
    bookIndex: currentBookIndex,
    chapter: currentChapter,
  })

  let remainingAfter = range.after
  bookIdx = currentBookIndex
  ch = currentChapter + 1
  while (remainingAfter > 0 && bookIdx < books.length) {
    const book = books[bookIdx]
    if (ch <= book.chapterCount) {
      refs.push({ bookId: book.id, bookIndex: bookIdx, chapter: ch })
      remainingAfter--
      ch++
    } else {
      bookIdx++
      ch = 1
    }
  }
  return refs
}
