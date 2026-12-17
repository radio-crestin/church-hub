import { useQuery } from '@tanstack/react-query'

import { MIX_DIFF_QUERY_KEY } from '../constants'
import { fetchChangesDiff } from '../service/fetchChangesDiff'
import { diffMixScene } from '../service/mixScenes'
import type { MixDiffEntry } from '../types'

/** What the Changes view compares: two moments of the log, or a scene against now or another (A/B). */
export type MixComparison =
  | { kind: 'moments'; from: number; to: number | null; locatorId?: number }
  | { kind: 'scene'; id: number; against: number | 'now' }

/** The comparison's differences; re-read when the log or the scenes change. */
export function useMixDiff(comparison: MixComparison | null) {
  return useQuery<MixDiffEntry[]>({
    queryKey: [...MIX_DIFF_QUERY_KEY, comparison],
    queryFn: () => {
      if (!comparison) return []
      if (comparison.kind === 'scene') {
        return diffMixScene(comparison.id, comparison.against)
      }
      return fetchChangesDiff({
        since: comparison.from,
        until: comparison.to ?? undefined,
      })
    },
    enabled: comparison !== null,
  })
}
