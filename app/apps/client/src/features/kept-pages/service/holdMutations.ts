import type {
  Mutation,
  MutationObserver,
  QueryClient,
} from '@tanstack/react-query'

import type { HeldData } from '../types'

/**
 * Keeps the saves of a page being hidden followed to their end: React Query
 * lets go of one the page no longer watches, and the page would come back
 * waiting for it forever, its buttons off. Collects the saves let go from now
 * until `hold`, and follows them until `release`.
 */
export function holdMutations(client: QueryClient): HeldData {
  const letGo: { mutation: Mutation; observer: MutationObserver }[] = []
  const stopCollecting = client.getMutationCache().subscribe((event) => {
    if (
      event.type === 'observerRemoved' &&
      event.mutation.state.status === 'pending'
    )
      letGo.push({ mutation: event.mutation, observer: event.observer })
  })
  return {
    hold() {
      stopCollecting()
      for (const { mutation, observer } of letGo) mutation.addObserver(observer)
    },
    release() {
      stopCollecting()
      for (const { mutation, observer } of letGo)
        if (!observer.hasListeners()) mutation.removeObserver(observer)
      letGo.length = 0
    },
  }
}
