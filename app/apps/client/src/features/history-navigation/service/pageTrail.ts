import type { AnyRouter, RouterHistory } from '@tanstack/react-router'

/** A page of this window's history, as the router reads its address. */
export interface TrailPage {
  pathname: string
  search: Record<string, unknown>
}

const STORAGE_KEY = 'church-hub-page-trail'

/** The browser never tells what is behind a page: kept here, by position. */
let trail: (TrailPage | null)[] = readTrail()
let cameThroughHistory = false

/** The window's own storage lasts through a reload, as its history does. */
function readTrail(): (TrailPage | null)[] {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]')
  } catch {
    return []
  }
}

function saveTrail() {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(trail))
  } catch {
    // Without storage the trail starts again on a reload, nothing more.
  }
}

/** Keeps the page at each step of the window's history. */
export function followPageTrail(router: AnyRouter): void {
  const history: RouterHistory = router.history
  const recordPage = () => {
    const { pathname, search } = router.parseLocation(history.location)
    trail[history.location.state.__TSR_index] = { pathname, search }
    saveTrail()
  }
  recordPage()
  history.subscribe(({ action }) => {
    cameThroughHistory = action.type !== 'PUSH' && action.type !== 'REPLACE'
    // A new page drops the ones that were ahead.
    if (action.type === 'PUSH') {
      trail = trail.slice(0, history.location.state.__TSR_index)
    }
    recordPage()
  })
}

/** The page before the one at `index`, when it is one of the app's. */
export function pageBefore(index: number): TrailPage | null {
  return trail[index - 1] ?? null
}

/** Whether the open page was gone back (or forward) to, not opened anew. */
export function arrivedThroughHistory(): boolean {
  return cameThroughHistory
}
