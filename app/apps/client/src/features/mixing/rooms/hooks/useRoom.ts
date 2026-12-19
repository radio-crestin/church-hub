import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { Room } from '../types'

/** Everything saved about one room (room_get, read at roomQueryKey). */
export function useRoom(roomId: string | undefined) {
  return useMixingTool<Room & { active: boolean }>(
    'rooms',
    'room_get',
    { roomId },
    roomId !== undefined,
  )
}
