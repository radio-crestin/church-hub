import type { Room } from './types'
import type { mixingRooms } from '../../../db/schema/mixing-rooms'

type RoomRow = typeof mixingRooms.$inferSelect

const parsed = <T>(json: string | null): T | undefined =>
  json === null ? undefined : (JSON.parse(json) as T)

/** A stored row as a Room. */
export function toRoom(row: RoomRow): Room {
  return {
    id: row.id,
    name: row.name,
    ...(row.description !== null && { description: row.description }),
    ...(row.materials !== null && { materials: row.materials }),
    ...(row.micProfileId !== null && { micProfileId: row.micProfileId }),
    ...(row.dimensions !== null && {
      dimensions: parsed<Room['dimensions']>(row.dimensions),
    }),
    ...(row.geometry !== null && {
      geometry: parsed<Room['geometry']>(row.geometry),
    }),
    speakers: JSON.parse(row.speakers) as Room['speakers'],
    micPositions: JSON.parse(row.micPositions) as Room['micPositions'],
    pictures: JSON.parse(row.pictures) as Room['pictures'],
    measurements: JSON.parse(row.measurements) as Room['measurements'],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}
