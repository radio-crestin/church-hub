import { getRawDatabase } from '../../../db'
import { InvalidRequestError } from '../../heavy-work/InvalidRequestError'
import type {
  BibleTranslation,
  CreateTranslationInput,
  ParsedBible,
} from '../types'

const VERSES_PER_INSERT = 500

/**
 * Adds a translation with its books and verses, inside the caller's
 * transaction: whole, or not at all. Its search index comes after
 * (text-search/indexVersesInPieces).
 */
export function saveTranslation(
  { name, abbreviation, language }: CreateTranslationInput,
  { books }: ParsedBible,
): BibleTranslation {
  const db = getRawDatabase()
  const now = Math.floor(Date.now() / 1000)
  const taken = db
    .query('SELECT 1 FROM bible_translations WHERE abbreviation = ?')
    .get(abbreviation)
  if (taken) {
    throw new InvalidRequestError(
      `Translation with abbreviation "${abbreviation}" already exists`,
    )
  }

  const id = Number(
    db.run(
      `INSERT INTO bible_translations (name, abbreviation, language, source_filename, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name, abbreviation, language, null, now, now],
    ).lastInsertRowid,
  )
  let verseCount = 0
  for (const { bookCode, bookName, bookOrder, chapters } of books) {
    const bookId = Number(
      db.run(
        `INSERT INTO bible_books (translation_id, book_code, book_name, book_order, chapter_count, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, bookCode, bookName, bookOrder, chapters.length, now],
      ).lastInsertRowid,
    )
    const rows = chapters.flatMap(({ chapter, verses }) =>
      verses.map(({ verse, text }) => [id, bookId, chapter, verse, text, now]),
    )
    for (let at = 0; at < rows.length; at += VERSES_PER_INSERT) {
      const some = rows.slice(at, at + VERSES_PER_INSERT)
      db.run(
        `INSERT INTO bible_verses (translation_id, book_id, chapter, verse, text, created_at)
         VALUES ${some.map(() => '(?, ?, ?, ?, ?, ?)').join(', ')}`,
        some.flat(),
      )
    }
    verseCount += rows.length
  }
  return {
    id,
    name,
    abbreviation,
    language,
    sourceFilename: null,
    bookCount: books.length,
    verseCount,
    createdAt: now,
    updatedAt: now,
  }
}
