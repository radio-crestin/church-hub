import type { Query, QueryClient } from '@tanstack/react-query'

import { MIX_DIFF_QUERY_KEY } from '../constants'
import type { MixComparison } from '../hooks/useMixDiff'

/** How long the log stays still before a scene is compared with now again. */
const SETTLE_MS = 2000
/** Under steady changes (a long drag, an agent), it still compares at least this often. */
const MAX_WAIT_MS = 5000

let later: ReturnType<typeof setTimeout> | null = null
/** When the first change still waiting to be compared came. */
let waitingSince: number | null = null

const comparisonOf = (query: Query) =>
  query.queryKey[MIX_DIFF_QUERY_KEY.length] as MixComparison | undefined

/**
 * The log changed: a scene compared with now is read again once the changes
 * settle, since that reads the whole console: a fader drag re-reads it once,
 * not on every step, and steady changes at least every MAX_WAIT_MS.
 */
export function refreshDiffs(queryClient: QueryClient): void {
  if (later) clearTimeout(later)
  const now = Date.now()
  waitingSince ??= now
  const wait = Math.min(SETTLE_MS, waitingSince + MAX_WAIT_MS - now)
  later = setTimeout(
    () => {
      later = null
      waitingSince = null
      void queryClient.invalidateQueries({
        queryKey: MIX_DIFF_QUERY_KEY,
        predicate: (query) => comparisonOf(query)?.against === 'now',
      })
    },
    Math.max(wait, 0),
  )
}
