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
  const name = normalizeText(query)
  return (
    matchBook(name, books) ??
    (name.endsWith('ul') ? matchBook(name.slice(0, -2), books) : undefined)
  )
}

function matchBook(name: string, books: BibleBook[]): BibleBook | undefined {
  if (!name) return undefined
  return (
    books.find((book) => normalizeText(book.bookName) === name) ??
    books.find((book) => normalizeText(book.bookName).startsWith(name)) ??
    books.find((book) => normalizeText(book.bookCode) === name)
  )
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // Remove diacritics
    .replace(/[^a-z0-9]/g, '') // Remove non-alphanumeric
}
