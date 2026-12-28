import type { HistoryState, ParsedLocation } from '@tanstack/react-router'

import { reopeningState } from '~/features/bible/loaders/bibleOpeningRedirect'

/**
 * What the history keeps with a page the menu reopens where it was left: a
 * song or a chapter has its section's search page behind it, and a Bible left
 * on its books stays there.
 */
export function reopenedState({
  pathname,
  search,
  state,
}: ParsedLocation): HistoryState {
  if (pathname.startsWith('/songs/')) {
    const { q, aiSearchId } = search as { q?: string; aiSearchId?: number }
    return { searchBehind: { to: '/songs', search: { q, aiSearchId } } }
  }
  if (pathname === '/bible') {
    const { chapter } = search as { chapter?: number }
    return chapter === undefined ? { isSearchBehind: true } : reopeningState()
  }
  return state
}
