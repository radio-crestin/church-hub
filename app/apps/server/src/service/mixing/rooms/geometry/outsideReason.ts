import { ceilingHeightAt } from './ceilingHeightAt'
import type { RoomGeometry, Vec3 } from '../types'

/** Why a point is not inside the room, or null when it is. */
export function outsideReason(geometry: RoomGeometry, p: Vec3): string | null {
  const height = ceilingHeightAt(geometry, p)
  if (height === null)
    return `(x=${p.x}, y=${p.y}) is outside the floor outline`
  if (p.z < 0) return `z=${p.z} is below the floor`
  if (p.z > height) {
    return `z=${p.z} is above the ceiling there (${height.toFixed(2)} m)`
  }
  return null
}
