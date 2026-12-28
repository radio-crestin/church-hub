import { useMixingTool } from '../../agents/hooks/useMixingTool'
import { useVirtualMixerArg } from '../../mixers/virtual/context/VirtualMixerContext'
import type { BroadcastSaved, BroadcastStatus } from '../types'

/** The desk's virtual mixer: its setup and live state (broadcast_get), read again on its `broadcast` ping. */
export function useBroadcast(enabled = true) {
  return useMixingTool<BroadcastSaved>(
    'broadcast',
    'broadcast_get',
    useVirtualMixerArg(),
    enabled,
  )
}

/** How the desk's virtual mixer runs now (broadcast_status); its meters and loudness stream apart, while watched. */
export function useBroadcastStatus(enabled = true) {
  return useMixingTool<BroadcastStatus>(
    'broadcast',
    'broadcast_status',
    useVirtualMixerArg(),
    enabled,
  )
}
