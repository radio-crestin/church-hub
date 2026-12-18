import type { Room } from './types'
import { getDatabase } from '../../../db'
import { mixingRooms } from '../../../db/schema/mixing-rooms'
import { emitMixingEvent } from '../mixingEvents'

const json = (value: unknown) =>
  value === undefined ? null : JSON.stringify(value)

/** Stores the room as given, and tells the Rooms pages it changed. */
export function upsertRoom(room: Room): Room {
  const row = {
    name: room.name,
    description: room.description ?? null,
    materials: room.materials ?? null,
    micProfileId: room.micProfileId ?? null,
    dimensions: json(room.dimensions),
    geometry: json(room.geometry),
    speakers: JSON.stringify(room.speakers),
    micPositions: JSON.stringify(room.micPositions),
    pictures: JSON.stringify(room.pictures),
    measurements: JSON.stringify(room.measurements),
    createdAt: new Date(room.createdAt),
    updatedAt: new Date(room.updatedAt),
  }
  getDatabase()
    .insert(mixingRooms)
    .values({ ...row, id: room.id })
    .onConflictDoUpdate({ target: mixingRooms.id, set: row })
    .run()
  emitMixingEvent({ type: 'rooms' })
  return room
}
