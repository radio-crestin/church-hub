import { findBookByName } from './findBookByName'
import type { BibleBook } from '../types'

export type ParsedReferenceType = 'book' | 'chapter' | 'verse' | 'none'

export interface ParsedReference {
  type: ParsedReferenceType
  bookName?: string
  chapter?: number
  verse?: number
  matchedBook?: BibleBook
}

export function parseReference(
  query: string,
  books: BibleBook[],
): ParsedReference {
  // Normalize: trim and collapse multiple spaces to single space
  const trimmed = query.trim().replace(/\s+/g, ' ')
  if (!trimmed) {
    return { type: 'none' }
  }

  // Try to match patterns like "ioan 3 16", "ioan 3:16", "ioan 3", "ioan"
  // Also supports "1 ioan", "2 petru", etc. A range or comma verse list
  // ("ioan 3:16-18", "ioan 3:16,17", "ioan 3:16-18,20") goes to its first verse.
  const referencePattern =
    /^(\d?\s*[a-zA-ZăâîșțĂÂÎȘȚ]+)\s*(\d+)?(?:[\s:,](\d+)(?:\s*[-–—,]\s*\d+)*)?$/i
  const match = trimmed.match(referencePattern)

  if (!match) {
    return { type: 'none' }
  }

  const [, bookPart, chapterStr, verseStr] = match
  const bookQuery = bookPart.trim().toLowerCase()

  // Find matching book
  const matchedBook = findBookByName(bookQuery, books)
  if (!matchedBook) {
    return { type: 'none' }
  }

  const chapter = chapterStr ? parseInt(chapterStr, 10) : undefined
  const verse = verseStr ? parseInt(verseStr, 10) : undefined

  // Validate chapter is within range
  if (chapter !== undefined && chapter > matchedBook.chapterCount) {
    return { type: 'none' }
  }

  if (verse !== undefined && chapter !== undefined) {
    return {
      type: 'verse',
      bookName: matchedBook.bookName,
      chapter,
      verse,
      matchedBook,
    }
  }

  if (chapter !== undefined) {
    return {
      type: 'chapter',
      bookName: matchedBook.bookName,
      chapter,
      matchedBook,
    }
  }

  return {
    type: 'book',
    bookName: matchedBook.bookName,
    matchedBook,
  }
}
