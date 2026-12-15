import type { BibleLastVisited } from '~/features/navigation'
import type { PresentedBibleTarget } from './presentedBibleTarget'

export interface LastReadChapterSearch {
  book: number
  bookName: string
  chapter: number
  verse?: number
  select?: true
}

/**
 * Where the Bible page reopens when opened without a verse (the sidebar, the
 * phone tab, the key): the chapter last read there, in the same translation.
 * The verse on the screen never pulls it elsewhere; when the chapter last
 * read is the live one, it opens at the live verse. Null when there is
 * nothing to reopen in this translation.
 */
export function lastReadChapterSearch(
  lastVisited: BibleLastVisited | undefined,
  primaryTranslationId: number,
  verseOnScreen: PresentedBibleTarget | null,
): LastReadChapterSearch | null {
  if (
    !lastVisited?.bookId ||
    !lastVisited.chapter ||
    !lastVisited.bookName ||
    lastVisited.translationId !== primaryTranslationId
  ) {
    return null
  }
  const isLiveChapter =
    verseOnScreen !== null &&
    verseOnScreen.translationId === lastVisited.translationId &&
    verseOnScreen.bookId === lastVisited.bookId &&
    verseOnScreen.chapter === lastVisited.chapter
  const verseIndex = isLiveChapter
    ? verseOnScreen.verseIndex
    : lastVisited.verseIndex
  return {
    book: lastVisited.bookId,
    bookName: lastVisited.bookName,
    chapter: lastVisited.chapter,
    verse: verseIndex !== undefined ? verseIndex + 1 : undefined,
    // A verse only selected, not shown: the page stays where it is read
    select: !isLiveChapter && verseIndex !== undefined ? true : undefined,
  }
}
