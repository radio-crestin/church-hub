import type { AnyRouteMatch, AnyRouter } from '@tanstack/react-router'

/** What the router's stores offer their readers (@tanstack/store). */
interface ReadableStore<T> {
  get: () => T
  subscribe: (listener: () => void) => { unsubscribe: () => void }
}

type PageStores = Record<string, unknown> & {
  __store: ReadableStore<unknown>
  matchStores: Map<string, ReadableStore<AnyRouteMatch>>
  getRouteMatchStore: (
    routeId: string,
  ) => ReadableStore<AnyRouteMatch | undefined>
}

/** The stores a page's router hooks read (@tanstack/react-router 1.170). */
const PAGE_STORES = [
  'location',
  'resolvedLocation',
  'matchesId',
  'firstId',
  'hasPending',
  'matchRouteDeps',
  'matches',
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
    return {
      get: () => {
        if (isShown()) last = read()
        return last
      },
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
      heldWhileHidden(() => (stores[name] as ReadableStore<unknown>).get()),
    )
  }
  define('matchStores', {
    get(id: string) {
      const open = stores.matchStores.get(id)
      if (!matchesById.has(id) && open) {
        let last = open.get()
        matchesById.set(
          id,
          heldWhileHidden(() => {
            last = stores.matchStores.get(id)?.get() ?? last
            return last
          }),
        )
      }
      return matchesById.get(id)
    },
  })
  define('getRouteMatchStore', (routeId: string) => {
    let match = matchesByRoute.get(routeId)
    if (!match) {
      match = heldWhileHidden(() => stores.getRouteMatchStore(routeId).get())
      matchesByRoute.set(routeId, match)
    }
    return match
  })
  return Object.create(live, { stores: { value: pageStores } })
}
