import { useQuery } from '@tanstack/react-query'

import { useSocketConnected } from '~/features/presentation/socket/socketStore'
import { useHasPermission } from '~/provider/permissions-provider'
import { type BackendStatus, getBackendStatus } from '../service/backendStatus'

/** Set at once by the `backend_status` WebSocket event, too. */
export const backendStatusQueryKey = ['backend', 'status'] as const

/**
 * While the backend doesn't answer, the pending count and the next try
 * change without an event: read them again this often.
 */
const POLL_MS = 15_000

/** Whether something is down: only then does the status change unannounced. */
const somethingDown = ({ sync, relay }: BackendStatus) =>
  sync.unreachableSince !== null ||
  sync.updateRequired ||
  sync.waitsForService ||
  relay.unreachableSince !== null

export function useBackendStatus() {
  const socketConnected = useSocketConnected()
  const canViewSettings = useHasPermission('settings.view')
  return useQuery({
    queryKey: backendStatusQueryKey,
    queryFn: getBackendStatus,
    // A device that isn't this computer can't read it: no polling there.
    // Otherwise the socket announces a backend going down or coming back.
    // A failed read (undefined) is tried again.
    refetchInterval: ({ state: { data } }) =>
      data === null || (data && socketConnected && !somethingDown(data))
        ? false
        : POLL_MS,
    retry: false,
    enabled: canViewSettings,
  })
}
