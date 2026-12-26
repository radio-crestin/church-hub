import { getRawDatabase } from '../../db'
import type { BibleTranslationFixture } from '../../db/migrations/seed-bibles'
import { yieldToRequests } from '../../utils/requestPriority'
import { gzipJsonStream } from '../sync/cloud/gzipJsonStream'

type BookRow = Omit<BibleTranslationFixture['books'][number], 'verses'> & {
  id: number
}

/**
 * One translation as a gzipped file, its books and verses in the shape a
 * Bible is seeded from; null when it is gone. Read a book at a time, what
 * the app shows going first.
 */
export async function buildBibleFile(id: number): Promise<Uint8Array | null> {
  const db = getRawDatabase()
  const translation = db
    .query<Omit<BibleTranslationFixture, 'books'>, [number]>(
      `SELECT id, name, abbreviation, language, source_filename AS sourceFilename
         FROM bible_translations WHERE id = ?`,
    )
    .get(id)
  if (!translation) return null
  const books = db
    .query<BookRow, [number]>(
      `SELECT id, book_code AS bookCode, book_name AS bookName,
              book_order AS bookOrder, chapter_count AS chapterCount
         FROM bible_books WHERE translation_id = ? ORDER BY book_order, id`,
    )
    .all(id)
  const versesOf = db.query<
    { chapter: number; verse: number; text: string },
    [number]
  >(
    `SELECT chapter, verse, text FROM bible_verses
       WHERE book_id = ? ORDER BY chapter, verse`,
  )
  const file: BibleTranslationFixture = { ...translation, books: [] }
  for (const book of books) {
    file.books.push({ ...book, verses: versesOf.all(book.id) })
    await yieldToRequests()
  }
  return new Uint8Array(await new Response(gzipJsonStream(file)).arrayBuffer())
}
