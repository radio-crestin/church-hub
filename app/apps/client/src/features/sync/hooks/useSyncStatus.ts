import { useQuery } from '@tanstack/react-query'

import { getSyncStatus } from '../service'

export const syncStatusQueryKey = ['sync', 'status'] as const

/** Poll cadence while a consumer (e.g. the settings section) is mounted. */
const STATUS_POLL_INTERVAL_MS = 30_000

/** `enabled`: false for whoever may not read it (no settings.view). */
export function useSyncStatus(enabled = true) {
  return useQuery({
    queryKey: syncStatusQueryKey,
    queryFn: getSyncStatus,
    refetchInterval: STATUS_POLL_INTERVAL_MS,
    enabled,
  })
}
