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
  const live = useMixingTool<Outputs>(
    'rooms',
    'room_list_outputs',
    { roomId },
    enabled,
  )
  const catalogue = useMixingTool<Outputs>(
    'rooms',
    'room_list_outputs',
    { roomId, mixerType: 'x32' },
    enabled && live.isError,
  )
  return live.data ?? catalogue.data
}
