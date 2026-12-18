import { activeRoomId } from './activeRoomId'
import { readRooms } from './readRooms'
import type { RoomSummary } from './types'

/** The rooms, the oldest first, with which one the active console mixes in. */
export function listRooms(): RoomSummary[] {
  const active = activeRoomId()
  return readRooms().map((room) => ({
    id: room.id,
    name: room.name,
    updatedAt: room.updatedAt,
    active: room.id === active,
    counts: {
      speakers: room.speakers.length,
      micPositions: room.micPositions.length,
      pictures: room.pictures.length,
      measurements: room.measurements.length,
    },
  }))
}
