import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { RoomSummary } from '../types'

/** The rooms, and which one the active console mixes in (room_list). */
export function useRooms() {
  return useMixingTool<RoomSummary[]>('rooms', 'room_list')
}
