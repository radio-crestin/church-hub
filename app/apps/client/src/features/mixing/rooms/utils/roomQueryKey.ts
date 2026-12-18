import { agentQueryKey } from '../../agents/constants'

/** The query key of one room's read (room_get), as useRoom reads it. */
export const roomQueryKey = (roomId: string) =>
  agentQueryKey('rooms', 'room_get', { roomId })
