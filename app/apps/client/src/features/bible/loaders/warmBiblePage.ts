import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import { primaryTranslationId } from './primaryTranslationId'
import { bibleBookmarkNotesQuery } from '../hooks/useBibleBookmarkNotes'
import { bibleBookmarksQuery } from '../hooks/useBibleBookmarks'
import { bibleHistoryQuery } from '../hooks/useBibleHistory'
import { booksQuery } from '../hooks/useBooks'
import { chaptersQuery } from '../hooks/useChapters'
import { versesQuery } from '../hooks/useVerses'
import { bibleTopicsQuery } from '../topics/hooks/useBibleTopics'
import {
  chapterRefsAround,
  OPENING_CHAPTER_RANGE,
} from '../utils/chapterRefsAround'

export interface BibleChapterTarget {
  book?: number
  chapter?: number
}

/** The books of the translation read, then the chapter open and its neighbours. */
async function warmChapters({ book, chapter }: BibleChapterTarget) {
  const translationId = await primaryTranslationId()
  if (translationId === undefined) return
  const books = await cacheQuery(booksQuery(translationId))
  if (!books || !book || !chapter) return
  const refs = chapterRefsAround(books, book, chapter, OPENING_CHAPTER_RANGE)
  await Promise.all([
    cacheQuery(chaptersQuery(book)),
    ...refs.map((ref) => cacheQuery(versesQuery(ref.bookId, ref.chapter))),
  ])
}

/** The Bible page's first screen: the chapter read, Istoric, Marcaje and Teme. */
export function warmBiblePage(target: BibleChapterTarget): Promise<void> {
  return warmFirstScreen([
    warmChapters(target),
    cacheQuery(bibleHistoryQuery()),
    cacheQuery(bibleBookmarksQuery()),
    cacheQuery(bibleBookmarkNotesQuery()),
    cacheQuery(bibleTopicsQuery()),
  ])
}
