import { getBackendStatus } from './getBackendStatus'
import { broadcastBackendStatus } from '../../websocket'
import { onReachabilityChange } from '../backend'

/**
 * Tells every open page when the sync service or the relay goes down or
 * comes back, or this version is too old to sync, so the "not synced"
 * indicator shows and clears at once.
 */
export function startBackendStatusBroadcast(): void {
  onReachabilityChange(() => {
    void getBackendStatus().then(broadcastBackendStatus)
  })
}
