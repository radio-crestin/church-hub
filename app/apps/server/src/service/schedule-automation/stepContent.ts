import type { ScheduleItem } from '../schedules/types'

/** "Psalmii 34:1" → its book, chapter and verse. */
export function parseReference(reference: string) {
  const match = reference.match(/(.+?)\s+(\d+):(\d+)/)
  if (!match) return { bookName: '', chapter: 1, verse: 1 }
  const [, bookName = '', chapter = '1', verse = '1'] = match
  return {
    bookName,
    chapter: Number.parseInt(chapter, 10),
    verse: Number.parseInt(verse, 10),
  }
}

/**
 * A Bible passage item's verses as the projection shows them. Shared
 * screens build the same ahead of time, for a program's coming items.
 */
export const stepVerses = (item: ScheduleItem) =>
  item.biblePassageVerses.map((v) => ({
    verseId: v.verseId,
    verse: parseReference(v.reference).verse,
    text: v.text,
  }))

/** A verses item's entries as the projection shows them (as stepVerses). */
export const stepEntries = (item: ScheduleItem) =>
  item.verseteTineriEntries.map((e) => ({
    id: e.id,
    personName: e.personName,
    reference: e.reference,
    bookCode: e.bookCode,
    bookName: e.bookName,
    startChapter: e.startChapter,
    startVerse: e.startVerse,
    endChapter: e.endChapter,
    endVerse: e.endVerse,
    text: e.text,
    sortOrder: e.sortOrder,
  }))
