import type { AnyRouter } from '@tanstack/react-router'

import { createPageRouter } from './createPageRouter'
import type { KeptPage } from '../types'
import { createContentsBox } from '../utils/createContentsBox'
import { openPageOf } from '../utils/openPageOf'

let pagesCreated = 0

/** A page opened for the first time, with a box of its own. */
export function createKeptPage(router: AnyRouter, key: string): KeptPage {
  const isOpen = () =>
    openPageOf(router.stores.activeMatchesSnapshot.state)?.key === key
  return {
    id: ++pagesCreated,
    router: createPageRouter(router, isOpen),
    address: null,
    box: createContentsBox(),
    isShown: false,
    isLetGo: false,
    portals: new Map(),
    scrolled: new Map(),
    stopFollowingScroll: () => {},
    playing: [],
    data: null,
    text: null,
  }
}
