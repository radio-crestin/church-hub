import type { AnyRouter } from '@tanstack/react-router'

import { createPageRouter } from './createPageRouter'
import type { KeptPage, OpenPage } from '../types'
import { areLoading } from '../utils/areLoading'
import { createContentsBox } from '../utils/createContentsBox'
import { openPageOf } from '../utils/openPageOf'

let pagesCreated = 0

/** A page opened for the first time, with a box of its own. */
export function createKeptPage(router: AnyRouter, open: OpenPage): KeptPage {
  let { item } = open
  // Two of a kind may be kept (a song with unsaved text, and another one).
  const isOpen = () => {
    const { activeMatchesSnapshot, pendingMatchesSnapshot } = router.stores
    const matches = activeMatchesSnapshot.state
    const now = openPageOf(matches)
    if (now?.key !== open.key || areLoading(matches)) return false
    // The address is already the next page's while that one loads.
    const next = openPageOf(pendingMatchesSnapshot.state)
    if (next && next.key !== open.key) return false
    if (page.isShown) item = now.item
    return now.item === item
  }
  const page: KeptPage = {
    id: ++pagesCreated,
    // Set below: it reads whether the page is open.
    router,
    address: null,
    box: createContentsBox(),
    isShown: false,
    isLetGo: false,
    isDiscarded: false,
    hasUnsavedEditor: false,
    portals: new Map(),
    scrolled: new Map(),
    stopFollowingScroll: () => {},
    onLetGo: new Set(),
    playing: [],
    live: undefined,
    data: null,
    text: null,
  }
  page.router = createPageRouter(router, isOpen)
  return page
}
