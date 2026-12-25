import type { AnyRouter, RouterHistory } from '@tanstack/react-router'

/** A section's search page, by address. */
export interface SearchPage {
  to: '/songs' | '/bible'
  search: Record<string, unknown>
}

declare module '@tanstack/react-router' {
  interface HistoryState {
    /**
     * Asked by a page the menu reopens (the last song, the last chapter): its
     * section's search page goes into the history right before it, so every
     * way back (arrow, phone, mouse, Alt+←) leads there.
     */
    searchBehind?: SearchPage
    /** This entry is such a search page: it never reopens the last page. */
    isSearchBehind?: true
    /** The last chapter, reopened: its selected verse was not just found. */
    isReopened?: true
  }
}

/** Puts the search page a new history entry asks for behind that entry. */
export function keepSearchBehind(router: AnyRouter): void {
  const history: RouterHistory = router.history
  history.subscribe(({ action, location }) => {
    if (action.type !== 'PUSH' && action.type !== 'REPLACE') return
    const { searchBehind, ...state } = location.state
    if (!searchBehind) return
    // Whether to leave the page before was already asked for `location`.
    const goOn = { ignoreBlocker: true }
    const { publicHref } = router.buildLocation(searchBehind)
    history.replace(publicHref, { isSearchBehind: true }, goOn)
    // Written now: pushes in the same tick would become a single entry.
    history.flush()
    history.push(location.href, state, goOn)
  })
}
