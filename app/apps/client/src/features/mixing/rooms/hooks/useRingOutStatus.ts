import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { RingOutStatus } from '../ringout/types'

/** The ring-out running now, with its progress; read again on every step the server pings. */
export function useRingOutStatus() {
  return useMixingTool<RingOutStatus>('ringout', 'ringout_status').data
}
