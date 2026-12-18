import { useQuery } from '@tanstack/react-query'

import { MIX_SCENES_QUERY_KEY } from '../constants'
import { fetchMixScenes } from '../service/mixScenes'
import type { SceneKind } from '../types'

/** Snapshots or one console's backups, newest first; re-read on the `scenes` ping. */
export function useMixScenes(
  filter: { kind: SceneKind; consoleId?: string },
  enabled = true,
) {
  return useQuery({
    queryKey: [...MIX_SCENES_QUERY_KEY, filter],
    queryFn: () => fetchMixScenes(filter),
    enabled,
  })
}
