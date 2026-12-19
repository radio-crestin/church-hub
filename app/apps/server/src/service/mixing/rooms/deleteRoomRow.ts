import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingRooms } from '../../../db/schema/mixing-rooms'
import { emitMixingEvent } from '../mixingEvents'

export function deleteRoomRow(roomId: string): void {
  getDatabase().delete(mixingRooms).where(eq(mixingRooms.id, roomId)).run()
  emitMixingEvent({ type: 'rooms' })
}
