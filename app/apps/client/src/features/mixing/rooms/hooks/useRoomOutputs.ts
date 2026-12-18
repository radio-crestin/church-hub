import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { MixerOutputRef } from '../types'

export interface OutputOption {
  ref: MixerOutputRef
  group: 'main' | 'bus' | 'matrix' | 'physical'
  /** A socket's mix, when one feeds it. */
  feeds?: string
}

interface Outputs {
  live: boolean
  outputs: OutputOption[]
}

/**
 * What a speaker can be fed from (room_list_outputs): read from the console
 * when one is connected, else the saved console's usual outputs (live: false).
 */
export function useRoomOutputs(roomId: string, enabled: boolean) {
  return useMixingTool<Outputs>(
    'rooms',
    'room_list_outputs',
    { roomId },
    enabled,
  ).data
}
