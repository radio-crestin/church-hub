import { type HistoryState, redirect } from '@tanstack/react-router'

import { getBibleLastVisited } from '~/features/navigation'
import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { withinFirstScreenWait } from '~/features/navigation/service/withinFirstScreenWait'
import { presentationStateQueryKey } from '~/features/presentation/hooks/usePresentationState'
import type { PresentationState } from '~/features/presentation/types'
import { queryClient } from '~/provider/QueryClientProvider'
import { primaryTranslationId } from './primaryTranslationId'
import { booksQuery } from '../hooks/useBooks'
import { lastReadChapterSearch } from '../utils/lastReadChapterSearch'
import { verseOnScreenOf } from '../utils/presentedBibleTarget'

async function lastReadSearch() {
  const translationId = await primaryTranslationId()
  if (translationId === undefined) return null
  const books = (await cacheQuery(booksQuery(translationId))) ?? []
  const presentationState = queryClient.getQueryData<PresentationState>(
    presentationStateQueryKey,
  )
  return lastReadChapterSearch(
    getBibleLastVisited(),
    translationId,
    verseOnScreenOf(presentationState, books),
  )
}

/** Puts the Bible's search or book list behind the chapter being reopened. */
export function reopeningState(): HistoryState {
  const q = getBibleLastVisited()?.searchQuery
  return {
    searchBehind: { to: '/bible', search: q ? { q } : {} },
    isReopened: true,
  }
}

/**
 * Opened without a verse, the Bible goes to the chapter last read before it
 * renders, so its first frame is that chapter, not the book list. When the
 * translation isn't known in time, the page reopens it itself.
 */
export async function bibleOpeningRedirect(): Promise<void> {
  const search = await withinFirstScreenWait(lastReadSearch())
  if (search) {
    throw redirect({
      to: '/bible',
      search,
      replace: true,
      state: reopeningState(),
    })
  }
}
