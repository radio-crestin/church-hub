import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { RingOutView } from '../ringout/types'

/** A room's ring-outs, newest first; read again on every `ringout` ping. */
export function useRingOuts(roomId: string) {
  return useMixingTool<RingOutView[]>('ringout', 'ringout_list', { roomId })
}
