import { normalizeBookName } from './normalizeBookName'
import type { BibleBook } from '../types'

/**
 * The book a typed name means: its full name, the start of it ("ioan",
 * "gen") or its code, with or without diacritics. A Romanian singular with
 * its article finds its book too: "Psalmul 23" is a psalm of "Psalmii".
 */
export function findBookByName(
  query: string,
  books: BibleBook[],
): BibleBook | undefined {
  const name = normalizeBookName(query)
  return (
    matchBook(name, books) ??
    (name.endsWith('ul') ? matchBook(name.slice(0, -2), books) : undefined)
  )
}

function matchBook(name: string, books: BibleBook[]): BibleBook | undefined {
  if (!name) return undefined
  return (
    books.find((book) => normalizeBookName(book.bookName) === name) ??
    books.find((book) => normalizeBookName(book.bookName).startsWith(name)) ??
    books.find((book) => normalizeBookName(book.bookCode) === name)
  )
}
