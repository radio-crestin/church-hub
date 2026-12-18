import { MixingInputError } from '../console/mixingErrors'

/** Church Hub's rooms: one for now; rooms of their own (size, speakers, mics) come with area 9. */
export const MAIN_ROOM = { id: 'main', name: 'Main room' }

/** The room asked for, the main one by default. */
export function requireRoom(roomId?: string): { id: string; name: string } {
  if (roomId === undefined || roomId === MAIN_ROOM.id) return MAIN_ROOM
  throw new MixingInputError(
    `No room "${roomId}": Church Hub has one room for now, "${MAIN_ROOM.id}"`,
  )
}
