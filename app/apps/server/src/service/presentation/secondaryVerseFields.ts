import type { TemporaryBibleContent } from './types'
import { getRawDatabase } from '../../db'

/** Where a verse is: the same book code, chapter and number in every translation. */
interface VersePlace {
  bookCode: string
  chapter: number
  verse: number
}

type SecondaryVerseFields = Pick<
  TemporaryBibleContent,
  'secondaryText' | 'secondaryBookName' | 'secondaryTranslationAbbreviation'
>

/**
 * The second translation shown under a verse stepped to: its text for that
 * verse, or none when it lacks the verse. The translation stays chosen
 * either way, so the verses after it show it again.
 */
export function secondaryVerseFields(
  abbreviation: string | undefined,
  place: VersePlace,
): SecondaryVerseFields {
  const secondary = abbreviation ? findVerse(abbreviation, place) : null
  return {
    secondaryText: secondary?.text,
    secondaryBookName: secondary?.bookName,
    secondaryTranslationAbbreviation: abbreviation,
  }
}

function findVerse(abbreviation: string, place: VersePlace) {
  return getRawDatabase()
    .query<
      { text: string; bookName: string },
      [string, string, number, number]
    >(
      `SELECT v.text AS text, b.book_name AS bookName
       FROM bible_verses v
       JOIN bible_books b ON b.id = v.book_id
       JOIN bible_translations t ON t.id = v.translation_id
       WHERE t.abbreviation = ? AND b.book_code = ? AND v.chapter = ? AND v.verse = ?`,
    )
    .get(abbreviation, place.bookCode, place.chapter, place.verse)
}
