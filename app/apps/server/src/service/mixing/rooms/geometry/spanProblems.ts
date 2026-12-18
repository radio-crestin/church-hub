import { MAX_ROOM_SIZE_M } from '../schemas'
import type { RoomGeometryInput } from '../types'

/** The room's span across, along and up, refused past MAX_ROOM_SIZE_M (the acoustics maths' limit). */
export function spanProblems(input: RoomGeometryInput): string[] {
  const xs = input.floor.map((p) => p.x)
  const ys = input.floor.map((p) => p.y)
  const zs = input.ceiling.flatMap((s) => s.outline.map((p) => p.z))
  const spans = {
    width: Math.max(...xs) - Math.min(...xs),
    length: Math.max(...ys) - Math.min(...ys),
    height: Math.max(0, ...zs),
  }
  return Object.entries(spans)
    .filter(([, span]) => span > MAX_ROOM_SIZE_M)
    .map(
      ([axis, span]) =>
        `the room's ${axis} is ${span.toFixed(1)} m; at most ${MAX_ROOM_SIZE_M} m`,
    )
}
