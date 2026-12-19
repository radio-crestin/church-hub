import { FOV_DEG } from './cameraPresets'
import { add } from './vector'
import { viewCamera } from './viewCamera'
import type { RoomGeometry, Vec3 } from '../types'

/** The part of the picture the room may fill, from the centre to the edge. */
const MARGIN = 0.92

/**
 * The closest distance along `direction` from which every corner of the room
 * shows, with a small margin: far enough for the bounding sphere, then halved
 * toward the room while it still fits.
 */
export function framedDistance(
  geometry: RoomGeometry,
  target: Vec3,
  direction: Vec3,
  aspect: number,
): number {
  const corners = geometry.surfaces.flatMap((s) => s.points)
  const half = 100
  const fits = (distance: number) => {
    const eye = add(target, direction, distance)
    const view = viewCamera(
      { eye, target, fovDeg: FOV_DEG, description: '' },
      2 * half * aspect,
      2 * half,
    )
    return corners.every((p) => {
      const at = view.project(p)
      return (
        at !== null &&
        at.depth > 0.1 &&
        Math.abs(at.x / half / aspect - 1) <= MARGIN &&
        Math.abs(at.y / half - 1) <= MARGIN
      )
    })
  }
  const { min, max } = geometry.stats.bounds
  const radius = Math.hypot(max.x - min.x, max.y - min.y, max.z - min.z) / 2
  const vertical = (FOV_DEG * Math.PI) / 360
  const horizontal = Math.atan(Math.tan(vertical) * aspect)
  let far = (radius / Math.sin(Math.min(vertical, horizontal))) * 1.02
  let near = far * 0.2
  if (!fits(far)) return far
  for (let i = 0; i < 24; i++) {
    const mid = (near + far) / 2
    if (fits(mid)) far = mid
    else near = mid
  }
  return far
}
