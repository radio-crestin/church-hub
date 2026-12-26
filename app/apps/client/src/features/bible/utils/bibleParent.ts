import type { BibleLocation } from './bibleLocationName'
import type { BibleNavigationState } from '../hooks/useBibleNavigation'

/**
 * The place above the open one: a chapter's book, a book's or a search's list
 * of books. Null on the books themselves.
 */
export function bibleParent({
  level,
  bookId,
  bookName,
  searchQuery,
}: BibleNavigationState): (BibleLocation & { bookId?: number }) | null {
  if (level === 'verses' && bookId && bookName) return { bookId, bookName }
  if (level !== 'books' || searchQuery) return {}
  return null
}
