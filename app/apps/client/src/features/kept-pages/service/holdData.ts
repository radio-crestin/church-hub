import type { QueryClient } from '@tanstack/react-query'

import { holdMutations } from './holdMutations'
import { holdQueries } from './holdQueries'
import type { HeldData } from '../types'

/** What a page being hidden reads and saves, kept for its return. */
export function holdData(client: QueryClient): HeldData {
  const held = [holdQueries(client), holdMutations(client)]
  return {
    hold: () => held.forEach((data) => data.hold()),
    release: () => held.forEach((data) => data.release()),
  }
}
