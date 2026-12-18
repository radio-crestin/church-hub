import { findRoom } from './findRoom'
import type { RoomCreate } from './schemas'
import { slugify } from './slugify'
import type { Room } from './types'
import { uniqueId } from './uniqueId'
import { upsertRoom } from './upsertRoom'

/** A new room, its id made from its name. */
export function createRoom(input: RoomCreate): Room {
  const id = uniqueId(slugify(input.name), (c) => findRoom(c) !== undefined)
  const now = new Date().toISOString()
  return upsertRoom({
    id,
    name: input.name,
    ...(input.dimensions && { dimensions: input.dimensions }),
    ...(input.materials && { materials: input.materials }),
    ...(input.description && { description: input.description }),
    speakers: [],
    micPositions: [],
    pictures: [],
    measurements: [],
    createdAt: now,
    updatedAt: now,
  })
}
