import { useCallback } from 'react'

import {
  useAddBibleBookmark,
  useBibleBookmarks,
  useRemoveBibleBookmark,
} from './useBibleBookmarks'
import type { BibleBookmarkStyleRange } from '../service'

/**
 * Bookmarks a verse, or clears it. A verse can be bookmarked more than once
 * (the panel and the import both allow duplicates), so turning it off removes
 * every copy - otherwise it would stay lit after a click.
 */
export function useToggleVerseBookmark() {
  const { data: bookmarks = [] } = useBibleBookmarks()
  const { mutate: addBookmark } = useAddBibleBookmark()
  const { mutate: removeBookmark } = useRemoveBibleBookmark()

  const isBookmarked = useCallback(
    (verseId: number) => bookmarks.some((b) => b.verseId === verseId),
    [bookmarks],
  )

  const toggle = useCallback(
    (verseId: number, styleRanges?: BibleBookmarkStyleRange[]) => {
      const existing = bookmarks.filter((b) => b.verseId === verseId)
      if (existing.length > 0) {
        for (const bookmark of existing) removeBookmark(bookmark.id)
        return
      }
      addBookmark({ verseId, styleRanges })
    },
    [bookmarks, addBookmark, removeBookmark],
  )

  return { isBookmarked, toggle }
}
