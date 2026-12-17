import type { Query, QueryClient } from '@tanstack/react-query'

import { MIX_DIFF_QUERY_KEY } from '../constants'
import type { MixComparison } from '../hooks/useMixDiff'

/** How long the log stays still before a scene is compared with now again. */
const SETTLE_MS = 2000

let later: ReturnType<typeof setTimeout> | null = null

const comparisonOf = (query: Query) =>
  query.queryKey[MIX_DIFF_QUERY_KEY.length] as MixComparison | null

/**
 * The log changed: comparisons of two moments re-read at once (the server
 * reads them from the log), a scene against now once the changes settle,
 * since that reads the whole console: a fader drag re-reads it once, not on
 * every step.
 */
export function refreshDiffs(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({
    queryKey: MIX_DIFF_QUERY_KEY,
    predicate: (query) => comparisonOf(query)?.kind === 'moments',
  })
  if (later) clearTimeout(later)
  later = setTimeout(() => {
    later = null
    void queryClient.invalidateQueries({
      queryKey: MIX_DIFF_QUERY_KEY,
      predicate: (query) => {
        const comparison = comparisonOf(query)
        return comparison?.kind === 'scene' && comparison.against === 'now'
      },
    })
  }, SETTLE_MS)
}
