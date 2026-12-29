/**
 * The page the user is on, as its route pattern (`/songs/$songId`), never
 * the address itself: ids, names and the server's address stay out of the
 * analytics. Read from the router at each use: a page can be pressed as soon
 * as it is drawn, before the router says it resolved.
 */
let readRouteId: () => string | undefined = () => undefined
let known = false

/** Where the page's route id is read from: the router. */
export function followRoute(read: () => string | undefined): void {
  readRouteId = read
}

/** Called each time a page resolves. */
export function markRouteKnown(): void {
  known = true
}

/** Whether a page has resolved yet. */
export function isRouteKnown(): boolean {
  return known
}

export function getCurrentRoute(): string {
  // Pathless layout groups like `/(root)` are not part of the page's path.
  const path = readRouteId()
    ?.replace(/\/\([^)]*\)/g, '')
    .replace(/\/$/, '')
  return path || '/'
}

/** The feature a route belongs to: its first segment (`songs`, `bible`). */
export function getCurrentFeature(): string {
  return getCurrentRoute().split('/')[1] || 'home'
}
