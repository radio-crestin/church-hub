import { useQuery } from '@tanstack/react-query'

import { useHasPermission } from '~/provider/permissions-provider'
import { getBackendStatus } from '../service/backendStatus'

/** Set at once by the `backend_status` WebSocket event, too. */
export const backendStatusQueryKey = ['backend', 'status'] as const

/** The pending count and the next try change without an event. */
const POLL_MS = 15_000

export function useBackendStatus() {
  const canViewSettings = useHasPermission('settings.view')
  return useQuery({
    queryKey: backendStatusQueryKey,
    queryFn: getBackendStatus,
    // A device that isn't this computer can't read it: no polling there.
    refetchInterval: (query) => (query.state.data === null ? false : POLL_MS),
    retry: false,
    enabled: canViewSettings,
  })
}
