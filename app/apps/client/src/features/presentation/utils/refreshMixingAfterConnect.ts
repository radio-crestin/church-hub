import type { QueryClient } from '@tanstack/react-query'

import { MIXING_QUERY_KEY } from '../../mixing/constants'
import { readAgain } from '../../mixing/utils/readAgain'

/**
 * The socket's first connection: Mixing changes by the second (an agent's
 * proposal, a fader), and a `mixing_changed` ping sent between the page's
 * first reads and this socket opening reached nobody here, so the Mixing
 * queries on screen read again once. Later reconnects reload them with the
 * rest (refreshLibraryAfterGap).
 */
export function refreshMixingAfterConnect(queryClient: QueryClient): void {
  readAgain(queryClient, MIXING_QUERY_KEY)
}
