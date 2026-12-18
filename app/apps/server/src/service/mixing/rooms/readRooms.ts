import { asc } from 'drizzle-orm'

import { toRoom } from './toRoom'
import type { Room } from './types'
import { getDatabase } from '../../../db'
import { mixingRooms } from '../../../db/schema/mixing-rooms'

/** Every room, the oldest first ("main" leads). */
export function readRooms(): Room[] {
  return getDatabase()
    .select()
    .from(mixingRooms)
    .orderBy(asc(mixingRooms.createdAt), asc(mixingRooms.id))
    .all()
    .map(toRoom)
}
