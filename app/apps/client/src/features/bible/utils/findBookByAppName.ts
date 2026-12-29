import bibleBooksEn from '~/i18n/locales/en/bibleBooks.json'
import bibleBooksRo from '~/i18n/locales/ro/bibleBooks.json'
import { normalizeBookName } from './normalizeBookName'
import type { BibleBook } from '../types'

/** What the app's own languages call each book, by its code. */
const APP_NAMES: Record<string, { name: string } | undefined>[] = [
  bibleBooksEn,
  bibleBooksRo,
]

/**
 * The book of a Bible in another language than the name typed: "John" in a
 * Romanian Bible, "Ioan" in an English one.
 */
export function findBookByAppName(
  query: string,
  books: BibleBook[],
): BibleBook | undefined {
  const typed = normalizeBookName(query)
  if (!typed) return undefined
  const find = (isIt: (name: string) => boolean) =>
    books.find(({ bookCode }) =>
      APP_NAMES.some((names) => {
        const name = names[bookCode]?.name
        return !!name && isIt(normalizeBookName(name))
      }),
    )
  return (
    find((name) => name === typed) ?? find((name) => name.startsWith(typed))
  )
}
