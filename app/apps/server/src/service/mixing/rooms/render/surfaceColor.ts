import { KIND_COLOR } from './renderColors'
import { centroid } from './vector'
import type { RoomGeometry, Surface } from '../types'

/** A surface's colour; ceilings from low (blue) to high (green), so levels read at a glance. */
export function surfaceColor(s: Surface, geometry: RoomGeometry): string {
  if (s.kind !== 'ceiling') return KIND_COLOR[s.kind]
  const { minHeightM: min, maxHeightM: max } = geometry.stats
  const t = max - min < 0.05 ? 0.5 : (centroid(s.points).z - min) / (max - min)
  return `hsl(${(215 - 95 * t).toFixed(0)}, 55%, 72%)`
}
