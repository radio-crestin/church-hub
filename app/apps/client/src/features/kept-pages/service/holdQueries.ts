import {
  type Query,
  type QueryClient,
  QueryObserver,
} from '@tanstack/react-query'

import type { HeldData } from '../types'

/**
 * Keeps the data of a page being hidden: React Query drops what nobody reads
 * after a while, and the page would come back empty. Collects the queries let
 * go from now until `hold`, and holds them, without ever loading them again,
 * until `release`.
 */
export function holdQueries(client: QueryClient): HeldData {
  const letGo = new Set<Query>()
  const stopCollecting = client.getQueryCache().subscribe((event) => {
    if (event.type === 'observerRemoved') letGo.add(event.query as Query)
  })
  let holds: (() => void)[] = []
  return {
    hold() {
      stopCollecting()
      holds = [...letGo].map((query) =>
        // An observer's options become its query's: they stay as they were.
        new QueryObserver(client, {
          ...query.options,
          queryKey: query.queryKey,
          enabled: false,
          notifyOnChangeProps: [],
        }).subscribe(() => {}),
      )
      letGo.clear()
    },
    release() {
      stopCollecting()
      for (const letGoOf of holds) letGoOf()
      holds = []
    },
  }
}
