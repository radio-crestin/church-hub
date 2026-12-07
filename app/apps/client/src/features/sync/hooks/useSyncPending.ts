import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { getSyncPending } from '../service'

export const syncPendingQueryKey = ['sync', 'pending'] as const

/** Same cadence as the status query, so both panels refresh together. */
const PENDING_POLL_INTERVAL_MS = 30_000

/**
 * Local changes waiting to be uploaded: the counts per kind and the newest
 * `limit`. A larger limit keeps the shorter list on screen while it loads.
 */
export function useSyncPending(limit: number) {
  return useQuery({
    queryKey: [...syncPendingQueryKey, limit],
    queryFn: () => getSyncPending(limit),
    refetchInterval: PENDING_POLL_INTERVAL_MS,
    placeholderData: keepPreviousData,
  })
}
