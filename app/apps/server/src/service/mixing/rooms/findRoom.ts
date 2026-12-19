import { eq } from 'drizzle-orm'

import { toRoom } from './toRoom'
import type { Room } from './types'
import { getDatabase } from '../../../db'
import { mixingRooms } from '../../../db/schema/mixing-rooms'

/** The room with this id, or undefined. */
export function findRoom(roomId: string): Room | undefined {
  const row = getDatabase()
    .select()
    .from(mixingRooms)
    .where(eq(mixingRooms.id, roomId))
    .get()
  return row && toRoom(row)
}
