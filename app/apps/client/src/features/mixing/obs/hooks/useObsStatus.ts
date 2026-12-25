import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { ObsStatus } from '../types'

/** OBS now, the last sync test and the profiles; read again on each `obs_sync` ping, never polled. */
export function useObsStatus(enabled = true) {
  return useMixingTool<ObsStatus>('obs_sync', 'obs_status', {}, enabled)
}
