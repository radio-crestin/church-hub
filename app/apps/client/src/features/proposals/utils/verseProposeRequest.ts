import type { ProposeRequest } from '../types'

interface Verse {
  bookCode: string
  bookName: string
  chapter: number
  verse: number
}

/**
 * A verse to propose, in its translation; the chapter's verses let the
 * passage run on to the chapter's end.
 */
export function verseProposeRequest(
  verse: Verse,
  translationId: number,
  chapterVerses: { chapter: number; verse: number }[],
): ProposeRequest {
  const lastVerse = chapterVerses.reduce(
    (last, v) => (v.chapter === verse.chapter ? Math.max(last, v.verse) : last),
    verse.verse,
  )
  return {
    target: {
      kind: 'bible',
      translationId,
      bookCode: verse.bookCode,
      startChapter: verse.chapter,
      startVerse: verse.verse,
      endChapter: verse.chapter,
      endVerse: verse.verse,
    },
    label: `${verse.bookName} ${verse.chapter}:${verse.verse}`,
    passage: { bookName: verse.bookName, lastVerse },
  }
}
