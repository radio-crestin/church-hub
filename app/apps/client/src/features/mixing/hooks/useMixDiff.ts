import { useQuery } from '@tanstack/react-query'

import { MIX_DIFF_QUERY_KEY } from '../constants'
import { diffMixScene } from '../service/mixScenes'
import type { MixDiffEntry } from '../types'

/** What the Changes pane compares: a snapshot or a backup against now or another (A/B). */
export interface MixComparison {
  id: number
  against: number | 'now'
}

/** The comparison's differences; re-read when the log or the scenes change. */
export function useMixDiff({ id, against }: MixComparison) {
  return useQuery<MixDiffEntry[]>({
    queryKey: [...MIX_DIFF_QUERY_KEY, { id, against }],
    queryFn: () => diffMixScene(id, against),
  })
}
