import { boxGeometry, compileGeometry } from './geometry'
import type { Room, RoomGeometry } from './types'

/** The room's 3D model, or a box from its dimensions, or null when neither is known. */
export function roomGeometry(room: Room): RoomGeometry | null {
  if (room.geometry) return room.geometry
  return room.dimensions ? compileGeometry(boxGeometry(room.dimensions)) : null
}
