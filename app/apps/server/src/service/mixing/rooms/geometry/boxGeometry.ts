import { v3 } from './vector'
import type { RoomDimensions, RoomGeometryInput } from '../types'

/** The 3D model of a plain rectangular room. */
export function boxGeometry(d: RoomDimensions): RoomGeometryInput {
  const corners = [
    { x: 0, y: 0 },
    { x: d.width, y: 0 },
    { x: d.width, y: d.length },
    { x: 0, y: d.length },
  ]
  return {
    floor: corners,
    ceiling: [
      {
        id: 'ceiling',
        name: 'ceiling',
        outline: corners.map((p) => v3(p.x, p.y, d.height)),
      },
    ],
  }
}
