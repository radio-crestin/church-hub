import type { AnyRouteMatch, AnyRouter } from '@tanstack/react-router'

/** What the router's stores offer their readers (@tanstack/store). */
interface ReadableStore<T> {
  readonly state: T
  get: () => T
  subscribe: (listener: () => void) => { unsubscribe: () => void }
}

type PageStores = Record<string, unknown> & {
  __store: ReadableStore<unknown>
  activeMatchStoresById: Map<string, ReadableStore<AnyRouteMatch>>
  getMatchStoreByRouteId: (
    routeId: string,
  ) => ReadableStore<AnyRouteMatch | undefined>
}

/** The stores a page's router hooks read (@tanstack/react-router 1.168). */
const PAGE_STORES = [
  'location',
  'resolvedLocation',
  'matchesId',
  'firstMatchId',
  'hasPendingMatches',
  'matchRouteReactivity',
  'activeMatchesSnapshot',
  'loadedAt',
  'status',
  'statusCode',
  'isLoading',
  '__store',
]

/**
 * The app's router as one kept page sees it: live while the page is the one
 * shown, and as it was left while another page is. So a hidden page neither
 * reads the next page's address as its own nor draws itself again for it.
 */
export function createPageRouter(
  live: AnyRouter,
  isShown: () => boolean,
): AnyRouter {
  const stores = live.stores as unknown as PageStores

  function heldWhileHidden<T>(read: () => T): ReadableStore<T> {
    let last = read()
    const get = () => {
      if (isShown()) last = read()
      return last
    }
    return {
      get state() {
        return get()
      },
      get,
      subscribe: (listener) => stores.__store.subscribe(listener),
    }
  }

  const matchesById = new Map<string, ReadableStore<AnyRouteMatch>>()
  const matchesByRoute = new Map<
    string,
    ReadableStore<AnyRouteMatch | undefined>
  >()
  const pageStores: PageStores = Object.create(stores)
  const define = (name: string, value: unknown) =>
    Object.defineProperty(pageStores, name, { value })

  for (const name of PAGE_STORES) {
    define(
      name,
      heldWhileHidden(() => (stores[name] as ReadableStore<unknown>).state),
    )
  }
  define('activeMatchStoresById', {
    get(id: string) {
      const open = stores.activeMatchStoresById.get(id)
      if (!matchesById.has(id) && open) {
        let last = open.state
        matchesById.set(
          id,
          heldWhileHidden(() => {
            last = stores.activeMatchStoresById.get(id)?.state ?? last
            return last
          }),
        )
      }
      return matchesById.get(id)
    },
  })
  define('getMatchStoreByRouteId', (routeId: string) => {
    let match = matchesByRoute.get(routeId)
    if (!match) {
      match = heldWhileHidden(
        () => stores.getMatchStoreByRouteId(routeId).state,
      )
      matchesByRoute.set(routeId, match)
    }
    return match
  })
  return Object.create(live, { stores: { value: pageStores } })
}
