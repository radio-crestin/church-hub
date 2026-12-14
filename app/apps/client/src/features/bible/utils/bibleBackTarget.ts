import type { BibleLocation } from './bibleLocationName'
import type { BibleNavigationState } from '../hooks/useBibleNavigation'

/**
 * Where the Bible page's Back leads, as the song page's leads to the songs:
 * after a move inside the Bible, the place it came from (a search, another
 * chapter); otherwise one level up, from a chapter to its book and from a
 * book or a search to the books. Null on the books themselves.
 */
export function bibleBackTarget(
  { level, bookName, searchQuery }: BibleNavigationState,
  cameFrom: BibleLocation | null,
): BibleLocation | null {
  if (cameFrom) return cameFrom
  if (level === 'verses' && bookName) return { bookName }
  if (level === 'chapters' || searchQuery) return {}
  return null
}
