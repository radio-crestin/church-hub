import { and, asc, eq, sql } from 'drizzle-orm'

import type { BibleVerse } from './types'
import { getDatabase } from '../../db'
import { bibleBooks, bibleVerses } from '../../db/schema'

interface PassageReference {
  bookCode: string
  startChapter: number
  startVerse: number
  endChapter: number
  endVerse: number
}

type PassageVerse = Pick<BibleVerse, 'chapter' | 'verse' | 'text'>

/**
 * The verses of a passage kept only as its reference and joined text (a
 * schedule slide's): those of the translation whose verses, joined by a
 * space, make that text; null when none does (the text was edited).
 */
export function findPassageByText(
  {
    bookCode,
    startChapter,
    startVerse,
    endChapter,
    endVerse,
  }: PassageReference,
  text: string,
): PassageVerse[] | null {
  const position = sql`(${bibleVerses.chapter}, ${bibleVerses.verse})`
  const rows = getDatabase()
    .select({
      translationId: bibleVerses.translationId,
      chapter: bibleVerses.chapter,
      verse: bibleVerses.verse,
      text: bibleVerses.text,
    })
    .from(bibleVerses)
    .innerJoin(bibleBooks, eq(bibleBooks.id, bibleVerses.bookId))
    .where(
      and(
        eq(bibleBooks.bookCode, bookCode.toUpperCase()),
        sql`${position} >= (${startChapter}, ${startVerse})`,
        sql`${position} <= (${endChapter}, ${endVerse})`,
      ),
    )
    .orderBy(
      asc(bibleVerses.translationId),
      asc(bibleVerses.chapter),
      asc(bibleVerses.verse),
    )
    .all()

  const byTranslation = Map.groupBy(rows, (row) => row.translationId)
  for (const verses of byTranslation.values()) {
    if (verses.map((verse) => verse.text).join(' ') === text) return verses
  }
  return null
}
