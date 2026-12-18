import { round } from './vector'
import type { RoomDimensions, RoomGeometry } from '../types'

/** Bounding box of a model, in the RoomDimensions shape. */
export function dimensionsOf(geometry: RoomGeometry): RoomDimensions {
  const { min, max } = geometry.stats.bounds
  return {
    width: round(max.x - min.x),
    length: round(max.y - min.y),
    height: geometry.stats.maxHeightM,
  }
}
