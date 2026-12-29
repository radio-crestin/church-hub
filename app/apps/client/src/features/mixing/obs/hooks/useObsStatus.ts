import { useMixingTool } from '../../agents/hooks/useMixingTool'
import { useMixingSubscription } from '../../hooks/useMixingSubscription'
import type { ObsStatus } from '../types'

/** OBS now, the last sync test and the profiles; read again on each `obs_sync` ping, which it asks the server for, never polled. */
export function useObsStatus(enabled = true) {
  useMixingSubscription()
  return useMixingTool<ObsStatus>('obs_sync', 'obs_status', {}, enabled)
}
