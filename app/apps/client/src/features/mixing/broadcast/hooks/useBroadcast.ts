import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { BroadcastSaved, BroadcastStatus } from '../types'

/** The broadcast mix's setup and live state (broadcast_get), read again on its `broadcast` ping. */
export function useBroadcast(enabled = true) {
  return useMixingTool<BroadcastSaved>(
    'broadcast',
    'broadcast_get',
    {},
    enabled,
  )
}

/** How the broadcast mix runs now (broadcast_status); its meters and loudness stream apart, while watched. */
export function useBroadcastStatus(enabled = true) {
  return useMixingTool<BroadcastStatus>(
    'broadcast',
    'broadcast_status',
    {},
    enabled,
  )
}
